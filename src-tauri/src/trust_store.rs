//! The relationship worker owns this connection (raw handles intentionally !Send).
//! Windows ships SQLite; no additional DLL, downloader or global cache is required.
//! Only reducer-owned state is persisted. History, day/budget, epoch and event
//! watermarks are serialized together, never as independent file writes.
use serde::{de::DeserializeOwned, Serialize};
use std::ffi::{c_char, c_int, c_void, CStr, CString};
use std::path::Path;
use std::ptr::{null, null_mut};

const FILE: &str = "relationship.sqlite3";
const APP_ID: &str = "1346720817"; // 0x50455431 (PET1)
const SCHEMA: i32 = 2;

#[path = "trust_memory.rs"]
mod memory;
pub(crate) use memory::{MemoryCommand, MemoryReply};
const MAX_BYTES: usize = 1024 * 1024;

#[derive(Debug, PartialEq, Eq)]
pub(crate) enum StoreError {
    Unavailable,
    Invalid,
    NewerSchema,
}

type Result<T> = std::result::Result<T, StoreError>;
pub(crate) struct TrustStore {
    db: Db,
    loaded: bool,
}

impl TrustStore {
    pub(crate) fn open(app_data_dir: &Path) -> Result<Self> {
        if !app_data_dir.is_absolute() {
            return Err(StoreError::Invalid);
        }
        std::fs::create_dir_all(app_data_dir).map_err(|_| StoreError::Unavailable)?;
        let path = app_data_dir.join(FILE);
        let new = match std::fs::symlink_metadata(&path) {
            Ok(meta) if meta.is_file() && meta.len() > 0 => false,
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => true,
            _ => return Err(StoreError::Invalid),
        };
        Self::open_db(path.to_str().ok_or(StoreError::Invalid)?, new)
    }

    pub(super) fn open_db(path: &str, new: bool) -> Result<Self> {
        let db = Db::open(path, new)?;
        db.query(c"PRAGMA trusted_schema=OFF", &[])?;
        db.query(c"PRAGMA synchronous=FULL", &[])?;
        db.query(c"PRAGMA secure_delete=ON", &[])?;
        // Keep the dedicated file locked for the worker's lifetime. A second
        // instance must not load stale state and overwrite the first instance.
        db.query(c"PRAGMA locking_mode=EXCLUSIVE", &[])?;
        db.transaction(|db| {
            let version = db.scalar(c"PRAGMA user_version")?.parse::<i32>().map_err(|_| StoreError::Invalid)?;
            if version > SCHEMA {
                return Err(StoreError::NewerSchema);
            }
            if version == 0 && new && db.scalar(c"SELECT count(*) FROM sqlite_master")? == "0" {
                db.query(c"CREATE TABLE trust_state(
                    id INTEGER PRIMARY KEY CHECK(id=1),
                    payload TEXT NOT NULL, checksum TEXT NOT NULL)", &[])?;
                db.query(c"INSERT INTO trust_state VALUES(1,'','new')", &[])?;
                db.query(c"PRAGMA application_id=1346720817", &[])?;
                db.query(c"PRAGMA user_version=1", &[])?;
            } else if version < 1 || db.scalar(c"PRAGMA application_id")? != APP_ID {
                return Err(StoreError::Invalid);
            }
            if db.scalar(c"PRAGMA quick_check(1)")? != "ok" {
                return Err(StoreError::Invalid);
            }
            Ok(())
        })?;
        Ok(Self { db, loaded: false })
    }

    // None is a freshly created store only. Malformed rows never become a default.
    // The worker also checks TrustState::validate before adopting the value.
    pub(crate) fn load<T: DeserializeOwned>(&mut self) -> Result<Option<T>> {
        self.loaded = false;
        let value = self.read_snapshot()?;
        self.loaded = true;
        Ok(value)
    }

    fn read_snapshot<T: DeserializeOwned>(&self) -> Result<Option<T>> {
        let rows = self.db.query(c"SELECT payload,checksum FROM trust_state WHERE id=1", &[])?;
        let [row] = rows.as_slice() else { return Err(StoreError::Invalid) };
        let [payload, checksum] = row.as_slice() else { return Err(StoreError::Invalid) };
        let value = if payload.is_empty() && checksum == "new" {
            None
        } else if &digest(payload) == checksum {
            Some(serde_json::from_str(payload).map_err(|_| StoreError::Invalid)?)
        } else {
            return Err(StoreError::Invalid);
        };
        Ok(value)
    }

    pub(crate) fn save<T: Serialize>(&mut self, next: &T) -> Result<()> {
        if !self.loaded { return Err(StoreError::Invalid); }
        let payload = serde_json::to_string(next).map_err(|_| StoreError::Invalid)?;
        if payload.len() + 16 > MAX_BYTES { return Err(StoreError::Invalid); }
        self.db.transaction(|db| {
            db.query(c"UPDATE trust_state SET payload=?1,checksum=?2 WHERE id=1",
                &[&payload, &digest(&payload)])?;
            if db.scalar(c"SELECT changes()")? != "1" { return Err(StoreError::Invalid); }
            Ok(())
        })
    }
}

// Stable FNV-1a catches accidental payload corruption, including valid-JSON bit
// flips not detectable by SQLite's page checks. Not an authentication scheme.
fn digest(payload: &str) -> String {
    let hash = payload.bytes().fold(0xcbf29ce484222325_u64, |acc, b|
        (acc ^ u64::from(b)).wrapping_mul(0x100000001b3));
    format!("{hash:016x}")
}

// Narrow system SQLite binding. SQL is compile-time constant; user values are
// length-bound parameters. The returned strings are owned before the next step.
type Handle = *mut c_void;
#[cfg_attr(windows, link(name = "winsqlite3"))]
#[cfg_attr(not(windows), link(name = "sqlite3"))]
unsafe extern "system" {
    fn sqlite3_open_v2(path: *const c_char, db: *mut Handle, flags: c_int, vfs: *const c_char) -> c_int;
    fn sqlite3_close(db: Handle) -> c_int;
    fn sqlite3_prepare_v2(db: Handle, sql: *const c_char, len: c_int, stmt: *mut Handle, tail: *mut *const c_char) -> c_int;
    fn sqlite3_bind_text(stmt: Handle, index: c_int, value: *const c_char, len: c_int, destructor: Option<unsafe extern "system" fn(Handle)>) -> c_int;
    fn sqlite3_step(stmt: Handle) -> c_int;
    fn sqlite3_column_count(stmt: Handle) -> c_int;
    fn sqlite3_column_text(stmt: Handle, index: c_int) -> *const u8;
    fn sqlite3_column_bytes(stmt: Handle, index: c_int) -> c_int;
    fn sqlite3_finalize(stmt: Handle) -> c_int;
}

struct Db(Handle);
struct Statement(Handle);
impl Drop for Db {
    fn drop(&mut self) {
        // SAFETY: only open hands out non-null handles; query finalizes all statements.
        unsafe { sqlite3_close(self.0); }
    }
}
impl Drop for Statement {
    fn drop(&mut self) {
        // SAFETY: the successful prepare gives this guard sole ownership.
        unsafe { sqlite3_finalize(self.0); }
    }
}

impl Db {
    fn open(path: &str, new: bool) -> Result<Self> {
        let path = CString::new(path).map_err(|_| StoreError::Invalid)?;
        let mut handle = null_mut();
        let flags = 2 | if new { 4 } else { 0 }; // READWRITE, CREATE only if absent
        // SAFETY: valid NUL-terminated UTF-8 path and writable out pointer.
        let rc = unsafe { sqlite3_open_v2(path.as_ptr(), &mut handle, flags, null()) };
        if handle.is_null() { return Err(StoreError::Unavailable); }
        let db = Self(handle); // SQLite may return a handle even on failure.
        if rc != 0 { return Err(StoreError::Unavailable); }
        Ok(db)
    }

    fn transaction<T>(&self, work: impl FnOnce(&Self) -> Result<T>) -> Result<T> {
        self.query(c"BEGIN EXCLUSIVE", &[])?;
        let result = work(self).and_then(|value| {
            self.query(c"COMMIT", &[])?;
            Ok(value)
        });
        if result.is_err() { let _ = self.query(c"ROLLBACK", &[]); }
        result
    }

    fn scalar(&self, sql: &'static CStr) -> Result<String> {
        let mut rows = self.query(sql, &[])?;
        if rows.len() != 1 || rows[0].len() != 1 { return Err(StoreError::Invalid); }
        Ok(rows.remove(0).remove(0))
    }

    fn query(&self, sql: &'static CStr, args: &[&str]) -> Result<Vec<Vec<String>>> {
        const ROW: c_int = 100;
        const DONE: c_int = 101;
        let mut statement = null_mut();
        let mut rows = Vec::new();
        let mut remaining = MAX_BYTES;
        // SAFETY: SQLite sees a live connection, one statement and borrowed UTF-8
        // inputs (SQLITE_STATIC). The guard drops before any input can expire;
        // SQLite column pointers are copied before stepping/finalizing.
        unsafe {
            if sqlite3_prepare_v2(self.0, sql.as_ptr(), -1, &mut statement, null_mut()) != 0 || statement.is_null() {
                return Err(StoreError::Unavailable);
            }
            let stmt = Statement(statement);
            for (i, value) in args.iter().enumerate() {
                let len = c_int::try_from(value.len()).map_err(|_| StoreError::Invalid)?;
                if sqlite3_bind_text(stmt.0, (i+1) as c_int, value.as_ptr().cast(), len, None) != 0 {
                    return Err(StoreError::Unavailable);
                }
            }
            loop {
                match sqlite3_step(stmt.0) {
                    DONE => return Ok(rows),
                    ROW => {
                        let mut row = Vec::new();
                        for i in 0..sqlite3_column_count(stmt.0) {
                            let ptr = sqlite3_column_text(stmt.0, i);
                            let len = sqlite3_column_bytes(stmt.0, i) as usize;
                            if ptr.is_null() || len > remaining { return Err(StoreError::Invalid); }
                            remaining -= len;
                            let bytes = std::slice::from_raw_parts(ptr, len);
                            row.push(std::str::from_utf8(bytes).map_err(|_| StoreError::Invalid)?.to_owned());
                        }
                        rows.push(row);
                    }
                    _ => return Err(StoreError::Unavailable),
                }
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::path::PathBuf;

    // Only a unique synthetic child of the OS temp directory, never a Tauri profile.
    struct TempDir(PathBuf);
    impl TempDir {
        fn new() -> Self {
            static N: std::sync::atomic::AtomicU64 = std::sync::atomic::AtomicU64::new(0);
            let path = std::env::temp_dir().join(format!(
                "pet测试-{}-{}-{}",
                std::process::id(),
                std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap().as_nanos(),
                N.fetch_add(1, std::sync::atomic::Ordering::Relaxed)
            ));
            std::fs::create_dir(&path).unwrap();
            Self(path)
        }
    }
    impl Drop for TempDir {
        fn drop(&mut self) {
            for suffix in ["", "-journal", "-wal", "-shm"] {
                let _ = std::fs::remove_file(self.0.join(format!("{FILE}{suffix}")));
            }
            let _ = std::fs::remove_dir(&self.0);
        }
    }

    #[test]
    fn single_writer_reopens_state_history_and_idempotence_as_a_unit() {
        let dir = TempDir::new();
        type State = (u64, u64, Vec<String>);
        let state: State = (5, u64::MAX, vec!["今天轻触 ' x".into()]);
        {
            let mut store = TrustStore::open(&dir.0).unwrap();
            assert!(store.save(&state).is_err());
            assert_eq!(store.load::<State>().unwrap(), None);
            store.save(&state).unwrap();
            assert!(TrustStore::open(&dir.0).is_err());
        }
        let mut db = TrustStore::open(&dir.0).unwrap();
        assert_eq!(db.load::<State>().unwrap(), Some(state));
    }

    #[test]
    fn interrupted_write_rolls_back_without_publishing_partial_state() {
        let mut store = TrustStore::open_db(":memory:", true).unwrap();
        assert_eq!(store.load::<u64>().unwrap(), None);
        store.save(&7).unwrap();
        let failed = store.db.transaction(|db| {
            db.query(c"UPDATE trust_state SET payload = '8'", &[])?;
            db.query(c"INSERT INTO no_such_table VALUES (1)", &[])?;
            Ok(())
        });
        assert!(failed.is_err());
        assert_eq!(store.load::<u64>().unwrap(), Some(7));
        store.db.query(c"PRAGMA query_only=ON", &[]).unwrap();
        assert!(store.save(&9).is_err());
        assert_eq!(store.load::<u64>().unwrap(), Some(7));
    }

    #[test]
    fn corrupt_empty_or_future_database_is_not_replaced() {
        let dir = TempDir::new();
        let p = dir.0.join(FILE);
        for content in [b"".as_slice(), b"not a database"] {
            std::fs::write(&p, content).unwrap();
            assert!(TrustStore::open(&dir.0).is_err());
            assert_eq!(std::fs::read(&p).unwrap(), content);
        }
        let dir = TempDir::new();
        {
            let db = TrustStore::open(&dir.0).unwrap();
            db.db.query(c"PRAGMA user_version=99", &[]).unwrap();
        }
        let before = std::fs::read(dir.0.join(FILE)).unwrap();
        assert!(matches!(TrustStore::open(&dir.0), Err(StoreError::NewerSchema)));
        assert_eq!(std::fs::read(dir.0.join(FILE)).unwrap(), before);
    }

    #[test]
    fn valid_json_bit_flip_cannot_silently_reset_or_overwrite() {
        let mut db = TrustStore::open_db(":memory:", true).unwrap();
        db.load::<u64>().unwrap();
        db.save(&40).unwrap();
        db.db.query(c"UPDATE trust_state SET payload='41'", &[]).unwrap();
        assert!(db.load::<u64>().is_err());
        assert!(db.save(&42).is_err());
    }

    #[test]
    fn fts_and_topic_policy_survive_restart_and_relationship_reset() {
        use super::MemoryCommand::*;
        let dir = TempDir::new();
        {
            let mut db = TrustStore::open(&dir.0).unwrap();
            db.load::<u64>().unwrap();
            db.save(&80).unwrap();
            db.memory(true, Remember{topic:"food".into(), text:"吃小鱼".into()}).unwrap();
            db.memory(true, Suppress{topic:"food".into(), suppressed:true}).unwrap();
            db.save(&40).unwrap();
        }
        let mut db = TrustStore::open(&dir.0).unwrap();
        assert_eq!(db.load::<u64>().unwrap(), Some(40));
        assert!(!db.topic_allowed(true, "food"));
        assert_eq!(db.memory(true, List).unwrap().facts.len(), 1);
        db.memory(true, Suppress{topic:"food".into(), suppressed:false}).unwrap();
        assert_eq!(db.memory(true, Search{topic:"food".into(), query:"小鱼".into()}).unwrap().facts.len(), 1);
    }
}
