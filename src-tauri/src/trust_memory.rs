//! Optional local memory. Only the explicit Remember control creates a fact.
//! Display and control stay in the settings window. No clipboard, input,
//! screen, inferred text, event transcript or network dependency.
use super::{Db, Result, StoreError, TrustStore};
use serde::{Deserialize, Serialize};

#[derive(Deserialize, Debug)]
#[serde(tag = "action", rename_all = "camelCase", deny_unknown_fields)]
pub(crate) enum MemoryCommand {
    List,
    Remember { topic: String, text: String },
    Forget { id: i64 },
    Suppress { topic: String, suppressed: bool },
    Search { topic: String, query: String },
}

#[derive(Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct MemoryReply {
    pub(crate) available: bool,
    pub(crate) suppressed: Vec<String>,
    pub(crate) facts: Vec<Fact>,
}

#[derive(Serialize)]
pub(crate) struct Fact {
    pub(crate) id: i64,
    pub(crate) topic: String,
    pub(crate) text: String,
}


#[derive(Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct MemoryView {
    pub(crate) available: bool,
    pub(crate) as_of: u64,
    pub(crate) last_interaction_at: Option<u64>,
    pub(crate) stable_streak: u8,
    pub(crate) suppressed_topic_ids: Vec<String>,
}

#[derive(Deserialize)]
struct Committed {
    model: Projection,
}
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Projection {
    enabled: bool,
    paused: bool,
    memory: bool,
    revision: u64,
    last_interaction_ms: Option<u64>,
    stable_streak: u8,
}

const TOPICS: [&str; 5] = ["food", "play", "reading", "rest", "work"];

fn topic_id(raw: &str) -> Result<&'static str> {
    match raw.trim().to_ascii_lowercase().as_str() {
        "food" | "喂食" | "食物" | "零食" => Ok("food"),
        "play" | "游戏" | "玩耍" => Ok("play"),
        "reading" | "阅读" | "看书" => Ok("reading"),
        "rest" | "休息" | "睡眠" => Ok("rest"),
        "work" | "工作" | "办公" => Ok("work"),
        _ => Err(StoreError::Invalid),
    }
}

// A quoted phrase of single-character tokens supports Chinese substrings,
// including one- and two-character words. User text is never MATCH syntax.
fn terms(text: &str) -> Result<String> {
    let mut tokens = String::new();
    for ch in text.chars().filter(|c| c.is_alphanumeric()) {
        if !tokens.is_empty() { tokens.push(' '); }
        tokens.push(ch.to_ascii_lowercase());
    }
    if tokens.is_empty() { return Err(StoreError::Invalid); }
    Ok(tokens)
}

impl TrustStore {
    // The caller passes the persisted permission, never a client-provided grant.
    // On any error: report memory unavailable; do not disable the relationship.
    pub(crate) fn memory(&mut self, enabled: bool, command: MemoryCommand) -> Result<MemoryReply> {
        use MemoryCommand::*;
        if !self.loaded { return Err(StoreError::Unavailable); }
        if !enabled && !matches!(command, Forget { .. } | Suppress { .. }) {
            return Ok(MemoryReply::default());
        }
        self.db.transaction(|db| {
            db.ensure_memory()?;
            let mut suppressed = db.suppressed_topics()?;
            match command {
                List => (),
                Remember { topic, text } => {
                    let topic = topic_id(&topic)?;
                    let text = text.trim();
                    if text.chars().count() > 240 || text.chars().any(char::is_control) {
                        return Err(StoreError::Invalid);
                    }
                    let tokens = terms(text)?;
                    db.query(c"INSERT INTO memory_facts(topic,body)
                        SELECT ?1,?2 WHERE (SELECT count(*) FROM memory_facts) < 128", &[topic, text])?;
                    if db.scalar(c"SELECT changes()")? != "1" { return Err(StoreError::Invalid); }
                    if !suppressed.iter().any(|s| s == topic) {
                        db.query(c"INSERT INTO fact_search(rowid,tokens) VALUES(last_insert_rowid(),?1)", &[&tokens])?;
                    }
                }
                Forget { id } => {
                    if id <= 0 { return Err(StoreError::Invalid); }
                    let id = id.to_string();
                    db.query(c"DELETE FROM fact_search WHERE rowid=?1", &[&id])?;
                    db.query(c"DELETE FROM memory_facts WHERE id=?1", &[&id])?;
                }
                Suppress { topic, suppressed: value } => {
                    let topic = topic_id(&topic)?;
                    db.query(c"UPDATE topic_policy SET suppressed=?1 WHERE topic=?2",
                        &[if value { "1" } else { "0" }, topic])?;
                    db.query(c"DELETE FROM fact_search WHERE rowid IN
                        (SELECT id FROM memory_facts WHERE topic=?1)", &[topic])?;
                    if !value {
                        for row in db.query(c"SELECT id,body FROM memory_facts WHERE topic=?1", &[topic])? {
                            let [id, body] = row.as_slice() else { return Err(StoreError::Invalid) };
                            db.query(c"INSERT INTO fact_search(rowid,tokens) VALUES(?1,?2)", &[id, &terms(body)?])?;
                        }
                    }
                    suppressed = db.suppressed_topics()?;
                }
                Search { topic, query } => {
                    let topic = topic_id(&topic)?;
                    if query.chars().count() > 240 { return Err(StoreError::Invalid); }
                    let rows = if suppressed.iter().any(|s| s == topic) {
                        Vec::new()
                    } else {
                        let phrase = format!("\"{}\"", terms(&query)?);
                        db.query(c"SELECT f.id,f.topic,f.body FROM fact_search
                            JOIN memory_facts f ON f.id=fact_search.rowid
                            WHERE f.topic=?1 AND fact_search MATCH ?2 ORDER BY f.id DESC LIMIT 20",
                            &[topic, &phrase])?
                    };
                    return reply(suppressed, rows);
                }
            }
            if !enabled { return Ok(MemoryReply::default()); }
            // List is explicit settings management, not a proactive suggestion:
            // keep suppressed facts deletable without unmuting them.
            reply(suppressed, db.query(c"SELECT id,topic,body FROM memory_facts ORDER BY id DESC LIMIT 128", &[])?)
        })
    }


    // A projection, not another writer. An out-of-date read cannot be used
    // to plan suggestions. The worker owns an exclusive connection.
    pub(crate) fn memory_view(&self, expected_revision: u64) -> MemoryView {
        let unavailable = MemoryView::default();
        if !self.loaded { return unavailable; }
        let Ok(Some(Committed { model })) = self.read_snapshot::<Committed>() else {
            return unavailable;
        };
        if !model.enabled || model.paused || !model.memory || model.revision != expected_revision {
            return unavailable;
        }
        let Ok(suppressed_topic_ids) = self.db.suppressed_topics() else { return unavailable };
        MemoryView {
            available: true,
            as_of: model.revision,
            last_interaction_at: model.last_interaction_ms,
            stable_streak: model.stable_streak,
            suppressed_topic_ids,
        }
    }

    pub(crate) fn first_fact_for_topic(&self, enabled: bool, topic: &str) -> Option<i64> {
        if !self.topic_allowed(enabled,topic){return None}
        let topic=topic_id(topic).ok()?;
        let rows=self.db.query(c"SELECT id FROM memory_facts WHERE topic=?1 ORDER BY id DESC LIMIT 1",&[topic]).ok()?;
        rows.first()?.first()?.parse().ok()
    }

    // A tombstoned fact cannot reappear via a queued candidate, even if the
    // same text is entered again. AUTOINCREMENT gives it a fresh identity.
    pub(crate) fn fact_allowed(&self, enabled: bool, id: i64, topic: &str) -> bool {
        let Ok(topic) = topic_id(topic) else { return false };
        id > 0 && self.topic_allowed(enabled, topic)
            && self.db.query(c"SELECT 1 FROM memory_facts WHERE id=?1 AND topic=?2", &[&id.to_string(), topic])
                .is_ok_and(|rows| rows.len() == 1)
    }

    // Call immediately before rendering a proposed topic as well as at retrieval.
    pub(crate) fn topic_allowed(&self, enabled: bool, topic: &str) -> bool {
        let Ok(topic) = topic_id(topic) else { return false };
        enabled && self.loaded && self.db.suppressed_topics().is_ok_and(|list| !list.iter().any(|s| s == topic))
    }
}

fn reply(suppressed: Vec<String>, rows: Vec<Vec<String>>) -> Result<MemoryReply> {
    let mut facts = Vec::with_capacity(rows.len());
    for row in rows {
        let [id, topic, text] = row.as_slice() else { return Err(StoreError::Invalid) };
        if !TOPICS.contains(&topic.as_str()) { return Err(StoreError::Invalid); }
        facts.push(Fact {
            id: id.parse().map_err(|_| StoreError::Invalid)?,
            topic: topic.clone(),
            text: text.clone(),
        });
    }
    Ok(MemoryReply { available: true, suppressed, facts })
}

impl Db {
    // Lazy, versioned migration. Actual FTS5 creation queries the system runtime's
    // support; errors roll back the tables and version without a degraded search.
    fn ensure_memory(&self) -> Result<()> {
        match self.scalar(c"PRAGMA user_version")?.as_str() {
            "2" => (),
            "1" => {
                self.query(c"CREATE TABLE topic_policy(
                    topic TEXT PRIMARY KEY, suppressed INTEGER NOT NULL CHECK(suppressed IN (0,1)))", &[])?;
                for topic in TOPICS {
                    self.query(c"INSERT INTO topic_policy VALUES(?1,0)", &[topic])?;
                }
                self.query(c"CREATE TABLE memory_facts(
                    id INTEGER PRIMARY KEY AUTOINCREMENT, topic TEXT NOT NULL, body TEXT NOT NULL)", &[])?;
                self.query(c"CREATE VIRTUAL TABLE fact_search USING fts5(tokens)", &[])?;
                self.query(c"PRAGMA user_version=2", &[])?;
            }
            _ => return Err(StoreError::Invalid),
        }
        Ok(())
    }

    fn suppressed_topics(&self) -> Result<Vec<String>> {
        let rows = self.query(c"SELECT topic,suppressed FROM topic_policy ORDER BY topic", &[])?;
        if rows.len() != TOPICS.len() { return Err(StoreError::Invalid); }
        let mut suppressed = Vec::new();
        for (row, expected) in rows.iter().zip(TOPICS) {
            let [topic, flag] = row.as_slice() else { return Err(StoreError::Invalid) };
            if topic != expected { return Err(StoreError::Invalid); }
            match flag.as_str() {
                "0" => (),
                "1" => suppressed.push(topic.clone()),
                _ => return Err(StoreError::Invalid),
            }
        }
        // Probe only a reserved rowid, never content from a muted topic.
        // If FTS5 vanished after a downgrade, fail closed on every candidate.
        self.query(c"SELECT rowid FROM fact_search WHERE rowid=0", &[])?;
        Ok(suppressed)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn fixture() -> TrustStore {
        let mut db = TrustStore::open_db(":memory:", true).unwrap();
        db.load::<u64>().unwrap();
        db.save(&81).unwrap();
        db
    }

    fn add(topic: &str, text: &str) -> MemoryCommand {
        MemoryCommand::Remember { topic: topic.into(), text: text.into() }
    }

    fn search(topic: &str, query: &str) -> MemoryCommand {
        MemoryCommand::Search { topic: topic.into(), query: query.into() }
    }

    #[test]
    fn fts5_matches_topic_scoped_cjk_and_forget_removes_index_entry() {
        let mut store = fixture();
        let reply = store.memory(true, add("food", "喜欢吃小鱼干")).unwrap();
        let id = reply.facts[0].id;
        store.memory(true, add("play", "玩小鱼玩具")).unwrap();
        let hit = store.memory(true, search("喂食", "小鱼")).unwrap();
        assert!(hit.available);
        assert_eq!(hit.facts.len(), 1);
        assert_eq!(hit.facts[0].text, "喜欢吃小鱼干");
        store.memory(true, MemoryCommand::Forget { id }).unwrap();
        assert!(store.memory(true, search("food", "小鱼")).unwrap().facts.is_empty());
        assert_eq!(store.db.scalar(c"SELECT count(*) FROM fact_search").unwrap(), "1");
        assert_eq!(store.load::<u64>().unwrap(), Some(81));
    }

    #[test]
    fn policy_is_checked_before_search_and_again_before_use() {
        let mut store = fixture();
        store.memory(true, add("work", "聊一聊测试")).unwrap();
        let hit = store.memory(true, search("work", "测试")).unwrap().facts.remove(0);
        assert!(store.topic_allowed(true, &hit.topic));
        store.memory(true, MemoryCommand::Suppress {topic:" 工作 ".into(), suppressed:true}).unwrap();
        assert!(!store.topic_allowed(true, &hit.topic));
        assert!(!store.topic_allowed(true, "unknown"));
        assert!(store.memory(true, search("work", "测试")).unwrap().facts.is_empty());
        // Even the physical FTS index no longer has a row for a suppressed topic.
        assert_eq!(store.db.scalar(c"SELECT count(*) FROM fact_search").unwrap(), "0");
        store.save(&40).unwrap(); // a relationship reset must not clear unrelated policy.
        assert!(!store.topic_allowed(true, "WORK"));
        store.memory(true, MemoryCommand::Suppress {topic:"WORK".into(), suppressed:false}).unwrap();
        assert_eq!(store.memory(true, search("work", "测试")).unwrap().facts.len(), 1);
    }

    #[test]
    fn off_never_enables_index_or_retrieves_but_explicit_erasure_is_allowed() {
        let mut store = fixture();
        assert!(!store.memory(false, add("play", "玩毛球")).unwrap().available);
        assert_eq!(store.db.scalar(c"PRAGMA user_version").unwrap(),"1");
        let id = store.memory(true, add("play", "玩毛球")).unwrap().facts[0].id;
        assert!(store.memory(false, search("play", "毛球")).unwrap().facts.is_empty());
        assert!(!store.topic_allowed(false, "play"));
        store.memory(false, MemoryCommand::Forget{id}).unwrap();
        assert!(store.memory(true, MemoryCommand::List).unwrap().facts.is_empty());
    }

    #[test]
    fn unavailable_policy_fails_closed_and_bad_request_cannot_inject_search_syntax() {
        let mut store = fixture();
        store.memory(true, add("rest", "可选的睡前音乐")).unwrap();
        assert!(store.memory(true, search("rest", r#"" OR *"#)).unwrap().facts.is_empty());
        assert!(store.memory(true, add("unclassified", "私有")).is_err());
        store.db.query(c"DELETE FROM topic_policy WHERE topic='rest'", &[]).unwrap();
        assert!(!store.topic_allowed(true, "rest"));
        assert!(!store.topic_allowed(true, "work"));
        assert!(store.memory(true, search("rest", "睡前")).is_err());
        assert_eq!(store.load::<u64>().unwrap(), Some(81));
    }

    #[test]
    fn failed_fts_migration_rolls_back_and_never_blocks_relationships() {
        let mut store = fixture();
        store.db.query(c"CREATE TABLE fact_search (junk TEXT)", &[]).unwrap();
        assert!(store.memory(true, MemoryCommand::List).is_err());
        assert_eq!(store.db.scalar(c"PRAGMA user_version").unwrap(), "1");
        assert_eq!(store.db.scalar(c"SELECT count(*) FROM sqlite_master WHERE name='topic_policy'").unwrap(), "0");
        assert!(!store.topic_allowed(true, "play"));
        store.save(&89).unwrap();
        assert_eq!(store.load::<u64>().unwrap(), Some(89));
    }

    #[test]
    fn failed_forget_rolls_back_both_tables() {
        let mut store = fixture();
        let id = store.memory(true, add("reading", "夜读故事")).unwrap().facts[0].id;
        store.db.query(c"CREATE TRIGGER abort_delete BEFORE DELETE ON memory_facts
            BEGIN SELECT RAISE(ABORT, 'test'); END", &[]).unwrap();
        assert!(store.memory(true, MemoryCommand::Forget{id}).is_err());
        assert_eq!(store.memory(true, search("reading", "故事")).unwrap().facts[0].id, id);
    }

    #[test]
    fn lost_index_denies_display_and_read_without_touching_trust() {
        let mut store = fixture();
        store.memory(true, add("work", "开会")).unwrap();
        assert!(store.topic_allowed(true, "work"));
        store.db.query(c"DROP TABLE fact_search", &[]).unwrap();
        assert!(!store.topic_allowed(true, "work"));
        assert!(store.memory(true, MemoryCommand::List).is_err());
        assert_eq!(store.load::<u64>().unwrap(), Some(81));
    }

    #[test]
    fn deleting_between_retrieval_and_render_blocks_the_old_candidate() {
        let mut store = fixture();
        let id = store.memory(true, add("reading", "故事")).unwrap().facts[0].id;
        assert!(store.fact_allowed(true, id, "reading"));
        assert!(!store.fact_allowed(false, id, "reading"));
        assert!(!store.fact_allowed(true, id, "work"));
        store.memory(true, MemoryCommand::Forget{id}).unwrap();
        store.memory(true, add("reading", "故事")).unwrap();
        assert!(!store.fact_allowed(true, id, "reading"));
    }

    #[test]
    fn view_is_bound_to_the_committed_envelope_revision() {
        let mut store = fixture();
        store.memory(true, MemoryCommand::Suppress { topic: "work".into(), suppressed: true }).unwrap();
        let mut data = serde_json::json!({
            "model":{"revision":9,"enabled":true,"paused":false,"memory":true,
                "stableStreak":2,"lastInteractionMs":88},
            "decision":{}, "options":null
        });
        store.save(&data).unwrap();
        assert!(!store.memory_view(8).available);
        assert!(!store.memory_view(10).available);
        let view = store.memory_view(9);
        assert!(view.available);
        assert_eq!(view.as_of,9);
        assert_eq!(view.stable_streak,2);
        assert_eq!(view.last_interaction_at,Some(88));
        assert_eq!(view.suppressed_topic_ids,vec!["work"]);
        data["model"]["memory"] = false.into();
        store.save(&data).unwrap();
        assert!(!store.memory_view(9).available);
    }
}
