//! Local trust reducer. The host supplies trusted UTC milliseconds and a
//! relationship day (YYYYMMDD); it never supplies points, tiers or raw input.
use serde::{Deserialize, Serialize};

const MAX_SCORE: u16 = 10_000;
const DAILY_CAP: u16 = 300;
const TOUCH_MS: u64 = 20 * 60_000;
const QUIET_MS: u64 = 30 * 60_000;
const HISTORY: usize = 20;

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub(crate) enum Tier {
    Wary,
    Observing,
    Accepted,
    Close,
    Attached,
}

const TIERS: [Tier; 5] = [Tier::Wary, Tier::Observing, Tier::Accepted, Tier::Close, Tier::Attached];

impl Tier {
    fn adjust(self, score: u16) -> Self {
        let mut i = self as usize;
        while i < 4 && score > [2500, 4500, 6500, 8500][i] {
            i += 1;
        }
        while i > 0 && score < [1500, 3500, 5500, 7500][i - 1] {
            i -= 1;
        }
        TIERS[i]
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub(crate) enum Variant {
    Glance,
    Blink,
    Tilt,
}

const HOUR: u64 = 3_600_000;
const DAY_MS: u64 = HOUR * 24;
const REPAIR_MS: u64 = 72 * HOUR;

// These two inputs deliberately do not implement Deserialize. A renderer
// cannot submit a reason or severity. Native gesture arbitration must certify
// real post-retreat contact (and three independent receipts for SevereScare).
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) enum Scare {
    RapidPoke,
    SuddenMotion,
    ForcedContact,
    SevereScare,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) enum Care {
    Feed,
    Play,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub(crate) enum Sensitivity {
    Low,
    Medium,
    High,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub(crate) enum Phase {
    Calm,
    Startled,
    Early,
    Middle,
    Late,
    Repair,
    Waiting,
}

#[derive(Clone, Copy, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct Signals {
    pub(crate) ear_fold: f32,
    pub(crate) pupil_scale: f32,
    pub(crate) tail_speed: f32,
    pub(crate) orientation: f32,
    pub(crate) rhythm: f32,
    pub(crate) delay_ms: u16,
}

// E / P / T / A / R. The final row is the instantaneous startle across tiers.
fn channels(tier: Tier, phase: Phase) -> [f32; 5] {
    let i = tier as usize;
    match phase {
        Phase::Calm => [
            [0.65, 1.25, 0.45, -0.85, 0.65],
            [0.43, 1.16, 0.65, -0.50, 0.80],
            [0.23, 1.05, 0.85,  0.05, 0.95],
            [0.13, 1.00, 1.00,  0.50, 1.00],
            [0.08, 1.00, 1.12,  0.85, 1.08],
        ][i],
        Phase::Early => [
            [0.95, 1.45, 0.15, -1.00, 0.48],
            [0.90, 1.42, 0.18, -0.96, 0.50],
            [0.86, 1.40, 0.20, -0.92, 0.52],
            [0.82, 1.38, 0.22, -0.88, 0.54],
            [0.78, 1.36, 0.24, -0.84, 0.56],
        ][i],
        Phase::Middle => [
            [0.84, 1.36, 0.24, -0.96, 0.54],
            [0.75, 1.32, 0.32, -0.82, 0.60],
            [0.67, 1.29, 0.40, -0.67, 0.66],
            [0.59, 1.26, 0.48, -0.53, 0.72],
            [0.52, 1.23, 0.54, -0.42, 0.76],
        ][i],
        Phase::Late | Phase::Repair | Phase::Waiting => [
            [0.72, 1.30, 0.36, -0.90, 0.60],
            [0.58, 1.23, 0.48, -0.65, 0.70],
            [0.44, 1.17, 0.60, -0.32, 0.80],
            [0.32, 1.12, 0.72,  0.02, 0.88],
            [0.24, 1.08, 0.82,  0.22, 0.94],
        ][i],
        Phase::Startled => [1.0, 1.55, 0.08, -1.0, 1.45],
    }
}

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct Episode {
    start: u64,
    until: u64,
    counts: [u32; 4],
    feed_used: bool,
    positive_today: bool,
    streak: u8,
    best: u8,
    quiet_ms: u64,
}

impl Episode {
    fn phase(&self, now: u64, cross_day: bool) -> (Phase, f32) {
        if now < self.until {
            let elapsed = now.saturating_sub(self.start);
            let total = self.until - self.start;
            return (if elapsed < 1200 {
                Phase::Startled
            } else if elapsed * 4 < total {
                Phase::Early
            } else if elapsed * 10 < total * 7 {
                Phase::Middle
            } else {
                Phase::Late
            }, 0.);
        }
        let elapsed = now - self.until;
        let ready = if cross_day {
            (self.best + 1) as f32 / 4.
        } else {
            self.quiet_ms as f32 / (3 * QUIET_MS) as f32
        };
        if elapsed < REPAIR_MS {
            (Phase::Repair, ready.min(elapsed as f32 / REPAIR_MS as f32))
        } else if ready < 1. {
            (Phase::Waiting, ready)
        } else {
            (Phase::Calm, 1.)
        }
    }
}

// The host maps clock time to a fixed relationship zone. Do not infer that
// two local days are adjacent from the elapsed hours (DST may add/remove one).
fn adjacent(day: i32, next: i32) -> bool {
    let (year, month, date) = (day / 10_000, day / 100 % 100, day % 100);
    let end = match month {
        2 if year % 4 == 0 && (year % 100 != 0 || year % 400 == 0) => 29,
        2 => 28,
        4 | 6 | 9 | 11 => 30,
        _ => 31,
    };
    let tomorrow = if date != end {
        day + 1
    } else if month == 12 {
        (year + 1) * 10_000 + 101
    } else {
        day + 101 - date
    };
    next == tomorrow
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub(crate) enum Reason {
    GentleTouch,
    QuietContact,
    Feed,
    Play,
    StableThree,
    RepairFeed,
    SuddenMotion,
    RapidPoke,
    ForcedContact,
    SevereScare,
    Neglect,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct Recent {
    pub(crate) reason: Reason,
    pub(crate) at_ms: u64,
    pub(crate) from: Tier,
    pub(crate) to: Tier,
    pub(crate) bonuses: Vec<Reason>,
    pub(crate) limited: bool,
}

// Audit fields stay on disk. Early positive-only rows have no audit section.
#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct Audit {
    rule_version: u8,
    epoch: u64,
    event_id: String,
    delta_centi: i16,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
struct StoredChange {
    #[serde(flatten)]
    summary: Recent,
    #[serde(default)]
    audit: Option<Audit>,
}

// This is the only public view. Never send the durable model to the renderer.
#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct TrustSnapshot {
    pub(crate) enabled: bool,
    pub(crate) paused: bool,
    pub(crate) epoch: u64,
    pub(crate) revision: u64,
    pub(crate) tier: Tier,
    pub(crate) variant: Variant,
    pub(crate) phase: Phase,
    pub(crate) progress: f32,
    pub(crate) defensive_tier: Tier,
    pub(crate) signals: Signals,
    pub(crate) sensitivity: Sensitivity,
    pub(crate) memory: bool,
    pub(crate) cross_day: bool,
    pub(crate) bottom_at_ms: Option<u64>,
    pub(crate) quiet_at_ms: Option<u64>,
    pub(crate) recent: Vec<Recent>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct TrustState {
    pub(crate) enabled: bool,
    pub(crate) paused: bool,
    pub(crate) epoch: u64,
    pub(crate) revision: u64,
    pub(crate) relationship_id: u64,
    pub(crate) sensitivity: Sensitivity,
    pub(crate) memory: bool,
    pub(crate) cross_day: bool,
    pub(crate) last_interaction_ms: Option<u64>,
    pub(crate) stable_streak: u8,
    score_centi: u16,
    contact_ms: u64,
    charged_days: u64,
    last_care_ms: Option<u64>,
    positive_today: bool,
    negative_today: bool,
    first_quiet_done: bool,
    milestone: bool,
    episode: Option<Episode>,
    episode_id: u64,
    bottom_pending: bool,
    #[serde(skip)]
    bottom_at_ms: Option<u64>,
    #[serde(skip)]
    quiet_at_ms: Option<u64>,
    tier: Tier,
    day: i32,
    credited: u16,
    last_effective_ms: u64,
    frozen_ms: Option<u64>,
    last_event_id: u64,
    last_touch_ms: Option<u64>,
    quiet_ms: u64,
    recent: Vec<StoredChange>,
    // Never credit the gap across restarts, sleep or a visibility change.
    #[serde(skip)]
    anchor_ms: Option<u64>,
}

impl Default for TrustState {
    fn default() -> Self {
        Self {
            enabled: false,
            paused: false,
            epoch: 0,
            revision: 0,
            relationship_id: 1,
            sensitivity: Sensitivity::Medium,
            memory: false,
            cross_day: true,
            last_interaction_ms: None,
            stable_streak: 0,
            score_centi: 4000,
            contact_ms: 0,
            charged_days: 0,
            last_care_ms: None,
            positive_today: false,
            negative_today: false,
            first_quiet_done: false,
            milestone: false,
            episode: None,
            episode_id: 0,
            bottom_pending: false,
            bottom_at_ms: None,
            quiet_at_ms: None,
            tier: Tier::Accepted,
            day: 0,
            credited: 0,
            last_effective_ms: 0,
            frozen_ms: None,
            last_event_id: 0,
            last_touch_ms: None,
            quiet_ms: 0,
            recent: Vec::new(),
            anchor_ms: None,
        }
    }
}

impl TrustState {
    pub(crate) fn validate(&self) -> bool {
        self.score_centi <= MAX_SCORE
            && self.tier.adjust(self.score_centi) == self.tier
            && self.credited <= DAILY_CAP
            && self.quiet_ms < QUIET_MS
            && (0..=99991231).contains(&self.day)
            && self.relationship_id > 0 && self.relationship_id <= self.revision.saturating_add(1)
            && self.stable_streak <= 3
            && self.contact_ms <= self.last_effective_ms
            && self.last_care_ms.is_none_or(|t| t <= self.last_effective_ms)
            && self.last_interaction_ms.is_none_or(|t| t <= self.last_effective_ms)
            && self.episode.as_ref().is_none_or(|e| {
                e.start <= self.last_effective_ms && e.until > e.start
                    && e.until - e.start <= REPAIR_MS && e.counts.iter().any(|&n| n > 0)
                    && e.streak <= e.best && e.best <= 3 && e.quiet_ms <= 3 * QUIET_MS
            })
            && self.recent.iter().all(|r| {
                r.summary.bonuses.len() <= 2 && r.audit.as_ref().is_none_or(|a| {
                    a.epoch <= self.epoch && a.rule_version == 2 && a.event_id.len() <= 32
                        && (-10_000..=300).contains(&a.delta_centi)
                })
            })
            && self.revision >= self.epoch
            && self.revision < (1 << 53) - 1
            && self.frozen_ms.is_none_or(|t| !self.running() && t <= self.last_effective_ms)
            && self.last_touch_ms.is_none_or(|t| t <= self.last_effective_ms)
            && self.recent.len() <= HISTORY
            && self.recent.first().is_none_or(|entry| {
                entry.summary.at_ms <= self.last_effective_ms && entry.summary.to == self.tier
            })
            && self.recent.windows(2).all(|pair| {
                pair[0].summary.at_ms >= pair[1].summary.at_ms && pair[0].summary.from == pair[1].summary.to
            })
    }

    pub(crate) fn snapshot(&self) -> TrustSnapshot {
        self.snapshot_at(self.last_effective_ms)
    }

    fn visual_time(&self, now: u64) -> u64 {
        self.frozen_ms.unwrap_or(now.max(self.last_effective_ms))
    }

    fn phase_at(&self, now: u64) -> (Phase, f32) {
        self.episode.as_ref().map_or((Phase::Calm, 1.), |e| e.phase(now, self.cross_day))
    }

    fn defensive_tier(&self, phase: Phase) -> Tier {
        if phase == Phase::Calm {
            self.tier
        } else if self.episode.as_ref().is_some_and(|e| e.counts[3] > 0) {
            Tier::Wary
        } else {
            TIERS[(self.tier as usize).saturating_sub(1)]
        }
    }

    pub(crate) fn snapshot_at(&self, now: u64) -> TrustSnapshot {
        let now = self.visual_time(now);
        let (phase, progress) = self.phase_at(now);
        TrustSnapshot {
            enabled: self.enabled,
            paused: self.paused,
            epoch: self.epoch,
            revision: self.revision,
            tier: self.tier,
            variant: match self.score_centi {
                0..4900 => Variant::Glance,
                4900..5800 => Variant::Blink,
                _ => Variant::Tilt,
            },
            phase,
            progress,
            defensive_tier: self.defensive_tier(phase),
            sensitivity: self.sensitivity,
            memory: self.memory,
            cross_day: self.cross_day,
            signals: self.frame_at(now, 1.),
            bottom_at_ms: self.bottom_at_ms.filter(|&t| now.saturating_sub(t) < 2800),
            quiet_at_ms: self.quiet_at_ms.filter(|&t| now.saturating_sub(t) < 2800),
            recent: self.recent.iter().map(|entry| entry.summary.clone()).collect(),
        }
    }

    pub(crate) fn frame_at(&self, now: u64, jitter: f32) -> Signals {
        let now = self.visual_time(now);
        let (phase, u) = self.phase_at(now);
        let effective = self.defensive_tier(phase);
        let mut v = channels(effective, phase);
        if matches!(phase, Phase::Repair | Phase::Waiting) {
            let smooth = u * u * (3. - 2. * u);
            for (channel, target) in v.iter_mut().zip(channels(self.tier, Phase::Calm)) {
                *channel += (target - *channel) * smooth;
            }
        }
        if let Some(t) = self.bottom_at_ms.filter(|_| phase == Phase::Calm && self.tier == Tier::Wary) {
            let age = now.saturating_sub(t);
            let weight = match age {
                0..300 => age as f32 / 300.,
                300..2300 => 1.,
                2300..2800 => (2800 - age) as f32 / 500.,
                _ => 0.,
            };
            v[0] = 0.60 + 0.05 * (1. - weight);
        }
        let base = [1050., 700., 380., 220., 140.][effective as usize];
        let factor = match phase {
            Phase::Calm => 1.,
            Phase::Startled => 0.,
            Phase::Early => 1.8,
            Phase::Middle => 1.5,
            Phase::Late => 1.25,
            Phase::Repair | Phase::Waiting => 1.25 - 0.25 * u,
        };
        let delay_ms = if phase == Phase::Startled {
            0
        } else {
            (base * factor * jitter.clamp(0.9, 1.1)).round().clamp(80., 1200.) as u16
        };
        Signals {
            ear_fold: v[0], pupil_scale: v[1], tail_speed: v[2],
            orientation: v[3], rhythm: v[4], delay_ms,
        }
    }

    pub(crate) fn bottom_ack(&mut self, epoch: u64, at_ms: u64) -> bool {
        let Some(started) = self.bottom_at_ms else { return false };
        if !self.running() || epoch != self.epoch || at_ms < started || at_ms - started >= 2800 {
            return false;
        }
        self.bottom_pending = false;
        self.bottom_at_ms = None;
        self.changed(at_ms)
    }

    fn running(&self) -> bool {
        self.enabled && !self.paused
    }

    pub(crate) fn clear_heartbeat(&mut self) {
        self.anchor_ms = None;
        self.bottom_at_ms = None;
        self.quiet_at_ms = None;
    }

    fn changed(&mut self, now: u64) -> bool {
        self.last_effective_ms = self.last_effective_ms.max(now);
        self.revision += 1;
        true
    }

    fn switch(&mut self, enabled: bool, paused: bool, now: u64) -> bool {
        if (enabled, paused) == (self.enabled, self.paused) {
            return false;
        }
        let now = now.max(self.last_effective_ms);
        let was_running = self.running();
        self.enabled = enabled;
        self.paused = paused;
        if was_running {
            self.frozen_ms = Some(now);
            self.break_streaks();
        } else if self.running() {
            if let Some(start) = self.frozen_ms.take() {
                let held = now - start;
                self.last_touch_ms = self.last_touch_ms.map(|t| t.saturating_add(held));
                self.last_care_ms = self.last_care_ms.map(|t| t.saturating_add(held));
                self.contact_ms = self.contact_ms.saturating_add(held);
                if let Some(e) = &mut self.episode {
                    e.start = e.start.saturating_add(held);
                    e.until = e.until.saturating_add(held);
                }
            } else {
                self.contact_ms = now;
            }
        }
        self.epoch += 1;
        self.last_event_id = 0;
        self.clear_heartbeat();
        self.changed(now)
    }

    pub(crate) fn set_enabled(&mut self, enabled: bool, now: u64) -> bool {
        self.switch(enabled, self.paused, now)
    }

    pub(crate) fn set_paused(&mut self, paused: bool, now: u64) -> bool {
        self.enabled && self.switch(self.enabled, paused, now)
    }

    pub(crate) fn reset(&mut self, now: u64) -> bool {
        *self = Self {
            enabled: self.enabled,
            paused: self.paused,
            epoch: self.epoch + 1,
            revision: self.revision,
            relationship_id: self.relationship_id + 1,
            sensitivity: self.sensitivity,
            memory: self.memory,
            cross_day: self.cross_day,
            contact_ms: now,
            frozen_ms: (!self.running()).then_some(now),
            ..Self::default()
        };
        self.changed(now)
    }

    fn current(&self, epoch: u64, now: u64, day: i32) -> bool {
        self.running() && epoch == self.epoch && now >= self.last_effective_ms
            && (1..=99991231).contains(&day) && day >= self.day
    }

    fn break_streaks(&mut self) {
        self.stable_streak = 0;
        self.milestone = false;
        self.positive_today = false;
        if let Some(e) = &mut self.episode {
            e.positive_today = false;
            e.streak = 0;
        }
    }

    pub(crate) fn set_options(&mut self, memory: bool, cross_day: bool, now: u64) -> bool {
        if (self.memory, self.cross_day) == (memory, cross_day) {
            return false;
        }
        self.memory = memory;
        self.milestone = false;
        self.stable_streak = 0;
        if self.cross_day != cross_day {
            self.cross_day = cross_day;
            self.break_streaks();
            self.charged_days = 0;
            self.contact_ms = self.visual_time(now);
            if let Some(e) = &mut self.episode {
                e.best = 0;
                e.quiet_ms = 0;
            }
        }
        self.changed(now)
    }

    pub(crate) fn set_sensitivity(&mut self, sensitivity: Sensitivity) -> bool {
        if self.sensitivity == sensitivity {
            return false;
        }
        self.sensitivity = sensitivity;
        self.changed(self.last_effective_ms)
    }

    // A day only becomes stable after it closes. Silent days break a run but
    // never undo a recovery milestone that was already reached.
    fn roll_day(&mut self, day: i32) {
        let consecutive = self.day != 0 && adjacent(self.day, day);
        let stable = self.cross_day && self.positive_today && !self.negative_today;
        if let Some(e) = &mut self.episode {
            if stable && e.positive_today {
                e.streak = (e.streak + 1).min(3);
                e.best = e.best.max(e.streak);
            }
            if !consecutive || !stable || !e.positive_today {
                e.streak = 0;
            }
            e.positive_today = false;
        }
        self.milestone = self.memory && consecutive && stable && self.stable_streak == 2;
        self.stable_streak = if stable && consecutive {
            (self.stable_streak + 1).min(3)
        } else {
            0
        };
        self.day = day;
        self.credited = 0;
        self.positive_today = false;
        self.negative_today = false;
        self.first_quiet_done = false;
    }

    fn record(&mut self, now: u64, reason: Reason, bonuses: Vec<Reason>, limited: bool, delta: i16) {
        let from = self.tier;
        self.tier = from.adjust(self.score_centi);
        if self.tier != Tier::Wary {
            self.bottom_at_ms = None;
            self.bottom_pending = false;
        }
        let event_id = match reason {
            Reason::QuietContact => format!("quiet:{now}"),
            Reason::Neglect => format!("neglect:{now}"),
            _ => format!("gesture:{}", self.last_event_id),
        };
        self.recent.insert(0, StoredChange {
            summary: Recent { reason, at_ms: now, from, to: self.tier, bonuses, limited },
            audit: Some(Audit { rule_version: 2, epoch: self.epoch, event_id, delta_centi: delta }),
        });
        self.recent.truncate(HISTORY);
    }

    fn debit(&mut self, amount: u16, reason: Reason, now: u64) {
        let before = self.score_centi;
        self.score_centi = self.score_centi.saturating_sub(amount);
        if before > 0 && self.score_centi == 0 {
            self.bottom_pending = true;
        }
        self.quiet_ms = 0;
        self.clear_heartbeat();
        self.record(now, reason, Vec::new(), before < amount, self.score_centi as i16 - before as i16);
    }

    fn settle(&mut self, now: u64, day: i32) -> bool {
        let mut dirty = false;
        if self.day != day {
            self.roll_day(day);
            dirty = true;
        }
        if self.episode.is_some() && self.phase_at(now).0 == Phase::Calm {
            self.episode = None;
            dirty = true;
        }
        if self.cross_day {
            let due = ((now - self.contact_ms) / DAY_MS).saturating_sub(2);
            if due > self.charged_days {
                if self.score_centi != 0 {
                    let amount = (due - self.charged_days).min(100) as u16 * 100;
                    self.debit(amount, Reason::Neglect, now);
                }
                self.charged_days = due;
                dirty = true;
            }
        }
        dirty
    }

    pub(crate) fn tick(&mut self, epoch: u64, now: u64, day: i32) -> bool {
        self.current(epoch, now, day) && self.settle(now, day) && self.changed(now)
    }

    fn contact(&mut self, now: u64) {
        self.contact_ms = now;
        self.charged_days = 0;
    }

    pub(crate) fn episode_id(&self) -> u64 { self.episode_id }

    pub(crate) fn fresh_event(&self, id: u64) -> bool { id > self.last_event_id }

    fn gesture(&mut self, epoch: u64, event_id: u64, now: u64, day: i32) -> bool {
        if !self.current(epoch, now, day) || event_id <= self.last_event_id {
            return false;
        }
        self.settle(now, day);
        self.last_event_id = event_id;
        self.last_interaction_ms = Some(now);
        self.contact(now);
        true
    }

    fn reward(&mut self, reason: Reason, now: u64, base: u16) {
        let phase = self.phase_at(now).0;
        self.positive_today = true;
        let mut bonuses = Vec::new();
        let mut requested = base;
        if self.milestone {
            self.milestone = false;
            bonuses.push(Reason::StableThree);
            requested += 200;
        }
        if let Some(e) = &mut self.episode {
            if now >= e.until {
                e.positive_today = true;
                if phase == Phase::Repair && !e.feed_used && reason == Reason::Feed {
                    e.feed_used = true;
                    bonuses.push(Reason::RepairFeed);
                    requested += 100;
                }
            }
        }
        if matches!(phase, Phase::Startled | Phase::Early | Phase::Middle | Phase::Late)
            || (phase == Phase::Repair && reason != Reason::QuietContact) {
            requested /= 2;
        }
        let credit = requested.min(DAILY_CAP - self.credited).min(MAX_SCORE - self.score_centi);
        self.credited += credit;
        self.score_centi += credit;
        self.record(now, reason, bonuses, credit < requested, credit as i16);
        if reason == Reason::QuietContact {
            if phase == Phase::Calm {
                if self.bottom_pending && self.tier == Tier::Wary {
                    self.bottom_at_ms = Some(now);
                } else if !self.first_quiet_done && (self.tier as u8) >= Tier::Accepted as u8 {
                    self.quiet_at_ms = Some(now);
                }
            }
            self.first_quiet_done = true;
        }
    }

    // Input is an already classified, completed single/double gesture. Consume
    // its monotonically increasing ID even if it falls inside the reward gap.
    pub(crate) fn touch(&mut self, epoch: u64, event_id: u64, now: u64, day: i32) -> bool {
        if !self.gesture(epoch, event_id, now, day) {
            return false;
        }
        if self.last_touch_ms.is_none_or(|t| now - t >= TOUCH_MS) {
            self.last_touch_ms = Some(now);
            self.reward(Reason::GentleTouch, now, 100);
        }
        self.changed(now)
    }

    // Only call for actual completion; a theatre preview is never a source.
    pub(crate) fn care(&mut self, epoch: u64, id: u64, now: u64, day: i32, care: Care) -> bool {
        if !self.gesture(epoch, id, now, day) {
            return false;
        }
        if self.last_care_ms.is_none_or(|t| now - t >= QUIET_MS) {
            self.last_care_ms = Some(now);
            let reason = match care { Care::Feed => Reason::Feed, Care::Play => Reason::Play };
            self.reward(reason, now, 200);
        }
        self.changed(now)
    }

    pub(crate) fn scare(&mut self, epoch: u64, id: u64, now: u64, day: i32, scare: Scare) -> bool {
        if !self.gesture(epoch, id, now, day) {
            return false;
        }
        self.negative_today = true;
        let i = scare as usize;
        if self.episode.as_ref().is_none_or(|e| now >= e.until) {
            self.episode_id = self.episode_id.saturating_add(1);
            self.episode = Some(Episode::default());
        }
        let e = self.episode.as_mut().expect("episode just opened");
        e.start = now;
        e.until = e.until.max(now.saturating_add([12, 24, 48, 72][i] * HOUR));
        let rate = [100_u32, 60, 30][e.counts[i].min(2) as usize];
        e.counts[i] = e.counts[i].saturating_add(1);
        let sensitivity = [75, 100, 125][self.sensitivity as usize];
        let base = [300, 400, 500, 1000][i];
        let amount = (base * rate * sensitivity + 5000) / 10_000;
        let reason = [Reason::RapidPoke, Reason::SuddenMotion,
            Reason::ForcedContact, Reason::SevereScare][i];
        self.debit(amount as u16, reason, now);
        self.changed(now)
    }

    // Eligibility must already include an unlocked desktop, known idle <5 min,
    // visibility, no dragging/preview, and a valid monotonic vs UTC delta.
    // False means no durable changes; keep the in-memory sampling anchor.
    pub(crate) fn heartbeat(&mut self, epoch: u64, eligible: bool, now: u64, day: i32) -> bool {
        if epoch != self.epoch {
            return false;
        }
        if !eligible || !self.current(epoch, now, day) {
            self.clear_heartbeat();
            return false;
        }
        let Some(previous) = self.anchor_ms.replace(now) else { return false };
        let elapsed = now.saturating_sub(previous);
        if !(1..=45_000).contains(&elapsed) {
            return false;
        }
        self.settle(now, day);
        let elapsed = elapsed.min(30_000);
        if !self.cross_day {
            if let Some(e) = &mut self.episode {
                e.quiet_ms = (e.quiet_ms + elapsed.min(now.saturating_sub(e.until))).min(3 * QUIET_MS);
            }
        }
        self.quiet_ms += elapsed;
        if self.quiet_ms >= QUIET_MS {
            self.quiet_ms -= QUIET_MS;
            self.contact(now);
            self.reward(Reason::QuietContact, now, 100);
        }
        self.changed(now)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const DAY: i32 = 20261201;
    const MIN: u64 = 60_000;

    fn active() -> TrustState {
        let mut state = TrustState::default();
        assert!(state.validate());
        assert!(!state.enabled);
        assert_eq!(state.tier, Tier::Accepted);
        assert_eq!(state.score_centi, 4000);
        assert!(!state.touch(0, 1, 0, DAY));
        assert!(state.set_enabled(true, 0));
        assert!(!state.set_enabled(true, 0));
        state
    }

    #[test]
    fn return_from_seven_fifteen_or_thirty_days_counts_only_real_companionship() {
        for (days, remaining) in [(7, 3500), (15, 2700), (30, 1200)] {
            let (when, day) = (days as u64 * D, DAY + days);
            let mut s = active();
            assert!(s.tick(s.epoch, when, day));
            assert_eq!(s.score_centi, remaining);
            let mut s = reopen(&s);
            assert!(!s.tick(s.epoch, when, day));
            assert!(!s.heartbeat(s.epoch, false, when + QUIET_MS, day));
            assert_eq!(s.score_centi, remaining);
            let start = when + QUIET_MS;
            for i in 0..60 { s.heartbeat(s.epoch, true, start + i * 30_000, day); }
            assert_eq!(s.score_centi, remaining);
            s.heartbeat(s.epoch, true, start + QUIET_MS, day);
            assert_eq!(s.score_centi, remaining + 100);
            assert_eq!(s.snapshot().recent.iter().filter(|r| r.reason == Reason::Neglect).count(), 1);
            assert_eq!(s.snapshot().recent[0].reason, Reason::QuietContact);
            assert!(s.validate());
        }
    }


    #[test]
    fn every_threshold_is_strict_and_history_matters() {
        for (i, edge) in [2500, 4500, 6500, 8500].into_iter().enumerate() {
            let (lo, hi) = (TIERS[i], TIERS[i + 1]);
            assert_eq!(lo.adjust(edge), lo);
            assert_eq!(lo.adjust(edge + 1), hi);
            assert_eq!(hi.adjust(edge - 1000), hi);
            assert_eq!(hi.adjust(edge - 1001), lo);
        }
        assert_eq!(Tier::Wary.adjust(10_000), Tier::Attached);
        assert_eq!(Tier::Attached.adjust(0), Tier::Wary);
    }

    #[test]
    fn a_single_or_double_touch_is_one_event_with_an_exact_cooldown() {
        let mut s = active();
        assert!(s.touch(s.epoch, 1, 0, DAY));
        assert_eq!(s.score_centi, 4100);
        s.touch(s.epoch, 2, 20 * MIN - 1, DAY);
        assert!(!s.touch(s.epoch, 2, 20 * MIN, DAY));
        assert_eq!(s.score_centi, 4100);
        assert!(s.touch(s.epoch, 3, 20 * MIN, DAY));
        assert_eq!((s.score_centi, s.recent.len()), (4200, 2));
    }

    #[test]
    fn pause_disable_reset_and_stale_events_are_distinct() {
        let mut s = active();
        let old = s.epoch;
        s.touch(old, 1, 0, DAY);
        assert!(s.set_paused(true, MIN));
        assert!(!s.touch(s.epoch, 2, 100 * MIN, DAY));
        assert!(s.set_paused(false, 101 * MIN));
        assert!(!s.touch(old, 3, 119 * MIN, DAY));
        s.touch(s.epoch, 4, 120 * MIN - 1, DAY);
        assert_eq!(s.score_centi, 4100);
        s.touch(s.epoch, 5, 120 * MIN, DAY);
        assert_eq!(s.score_centi, 4200);
        s.set_enabled(false, 121 * MIN);
        assert!(!s.touch(s.epoch, 6, 220 * MIN, DAY));
        s.set_enabled(true, 221 * MIN);
        s.touch(s.epoch, 7, 239 * MIN, DAY);
        assert_eq!(s.score_centi, 4200);
        let previous = s.epoch;
        assert!(s.reset(240 * MIN));
        assert!(s.enabled && !s.paused && s.recent.is_empty());
        assert_eq!(s.score_centi, 4000);
        assert!(!s.touch(previous, 8, 241 * MIN, DAY));
        assert!(s.validate());
    }

    #[test]
    fn heartbeat_credits_only_closed_bounded_intervals() {
        let mut s = active();
        let e = s.epoch;
        s.heartbeat(e, true, 0, DAY);
        s.heartbeat(e, false, 30_000, DAY);
        s.heartbeat(e, true, 60_000, DAY);
        s.heartbeat(e, true, 105_001, DAY);
        s.heartbeat(e, true, 150_001, DAY);
        assert_eq!(s.quiet_ms, 30_000);
        s.clear_heartbeat();
        let wake = 8 * 60 * MIN;
        for i in 0..59 {
            s.heartbeat(e, true, wake + i * 30_000, DAY);
        }
        assert_eq!(s.score_centi, 4000);
        s.heartbeat(e, true, wake + 59 * 30_000, DAY);
        assert_eq!((s.score_centi, s.quiet_ms), (4100, 0));
        assert_eq!(s.snapshot().recent[0].reason, Reason::QuietContact);
        s.heartbeat(e, true, wake + 59 * 30_000, DAY);
        assert_eq!(s.quiet_ms, 0);
    }

    #[test]
    fn daily_budget_is_shared_and_stale_day_cannot_refill_it() {
        let mut s = active();
        s.touch(s.epoch, 1, 0, DAY);
        s.touch(s.epoch, 2, 20 * MIN, DAY);
        for i in 0..=60 {
            s.heartbeat(s.epoch, true, 20 * MIN + i * 30_000, DAY);
        }
        s.touch(s.epoch, 3, 51 * MIN, DAY);
        assert_eq!(s.score_centi, 4300);
        assert!(!s.touch(s.epoch, 4, 80 * MIN, DAY - 1));
        s.touch(s.epoch, 5, 1440 * MIN, DAY + 1);
        assert_eq!(s.score_centi, 4400);
        assert!(s.validate());
    }

    #[test]
    fn progression_uses_score_not_days_and_history_stays_bounded() {
        let mut s = active();
        for d in 0..21 {
            for j in 0..3 {
                let t = (d * 1440 + j * 20) * MIN;
                s.touch(s.epoch, t + 1, t, DAY + d as i32);
            }
            let view = s.snapshot();
            match d + 1 {
                1 => assert_eq!(view.variant, Variant::Glance),
                4 => assert_eq!(view.variant, Variant::Blink),
                7 => assert_eq!(view.variant, Variant::Tilt),
                8 => assert_eq!(view.tier, Tier::Accepted),
                9 | 15 => assert_eq!(view.tier, Tier::Close),
                16 => assert_eq!(view.tier, Tier::Attached),
                _ => {}
            }
            assert!(s.validate());
        }
        assert_eq!(s.score_centi, 10_000);
        assert_eq!(s.recent.len(), 20);
        assert!(s.snapshot().recent.windows(2).all(|pair| pair[0].at_ms > pair[1].at_ms));
    }

    const H: u64 = 60 * MIN;
    const D: u64 = 24 * H;

    fn reopen(s: &TrustState) -> TrustState {
        let json = serde_json::to_string(s).unwrap();
        let restored: TrustState = serde_json::from_str(&json).unwrap();
        assert!(restored.validate());
        restored
    }

    #[test]
    fn no_private_state_leaks_or_anchors_survive_restart() {
        let mut s = active();
        s.touch(s.epoch, 1, 5, DAY);
        s.heartbeat(s.epoch, true, MIN, DAY);
        let mut saved = reopen(&s);
        assert!(!saved.touch(saved.epoch, 1, TOUCH_MS + 5, DAY));
        saved.heartbeat(saved.epoch, true, MIN + 30_000, DAY);
        assert_eq!(saved.quiet_ms, 0);
        let public = serde_json::to_string(&saved.snapshot()).unwrap();
        for key in ["score", "credited", "delta", "quietMs", "lastEventId", "lastContact"] {
            assert!(!public.contains(key));
        }
        assert!(public.contains("gentle_touch") && public.contains("atMs"));
        saved.score_centi = 10_001;
        assert!(!saved.validate());
        saved.score_centi = 4000;
        saved.credited = DAILY_CAP + 1;
        assert!(!saved.validate());
    }

    #[test]
    fn exact_neglect_cutoff_freezes_and_does_not_create_debt() {
        let mut s = active();
        s.tick(s.epoch, 3 * D - 1, DAY + 2);
        assert_eq!(s.score_centi, 4000);
        s.tick(s.epoch, 3 * D, DAY + 3);
        assert_eq!(s.score_centi, 3900);
        s.set_paused(true, 3 * D);
        s.set_paused(false, 7 * D);
        s.tick(s.epoch, 7 * D, DAY + 7);
        assert_eq!(s.score_centi, 3900);

        let mut r = active();
        r.tick(r.epoch, 42 * D, 20270112);
        assert_eq!(r.score_centi, 0);
        assert_eq!(r.recent.len(), 1);
        assert_eq!(r.snapshot().recent[0].reason, Reason::Neglect);
        let mut loaded = reopen(&r);
        assert!(!loaded.tick(loaded.epoch, 42 * D, 20270112));
        loaded.tick(loaded.epoch, 100 * D, 20270311);
        loaded.touch(loaded.epoch, 1, 100 * D, 20270311);
        assert_eq!(loaded.score_centi, 100);
        assert!(loaded.bottom_pending);
        for i in 0..=60 {
            loaded.heartbeat(loaded.epoch, true, 100 * D + i * 30_000, 20270311);
        }
        let end = 100 * D + QUIET_MS;
        assert_eq!(loaded.snapshot_at(end).bottom_at_ms, Some(end));
        assert_eq!(loaded.frame_at(end + 500, 1.).ear_fold, 0.60);
        assert!(!loaded.bottom_ack(loaded.epoch - 1, end));
        assert!(loaded.bottom_ack(loaded.epoch, end));
        assert!(!loaded.bottom_ack(loaded.epoch, end));
    }

    #[test]
    fn repeated_severe_events_decay_by_episode_and_never_shorten_a_deadline() {
        let mut s = active();
        let e = s.epoch;
        s.scare(e, 1, 23 * H, DAY, Scare::SevereScare);
        assert_eq!(s.score_centi, 3000);
        s.scare(e, 2, 24 * H, DAY + 1, Scare::SevereScare);
        assert_eq!(s.score_centi, 2400);
        s.set_paused(true, 24 * H);
        s.set_paused(false, 48 * H);
        let mut s = reopen(&s);
        let e = s.epoch;
        s.scare(e, 1, 48 * H, DAY + 2, Scare::SevereScare);
        assert_eq!(s.score_centi, 2100);
        assert!(!s.scare(e, 1, 49 * H, DAY + 2, Scare::SevereScare));
        s.scare(e, 2, 50 * H, DAY + 2, Scare::RapidPoke);
        assert_eq!(s.score_centi, 1800);
        assert_eq!(s.snapshot_at(120 * H - 1).phase, Phase::Late);
        assert_eq!(s.snapshot_at(120 * H).phase, Phase::Repair);
        s.scare(e, 3, 120 * H, DAY + 5, Scare::SevereScare);
        assert_eq!(s.score_centi, 800);
    }

    #[test]
    fn replay_88_to_78_to_repair_without_an_automatic_reward() {
        let mut s = active();
        s.score_centi = 8800;
        s.tier = Tier::Attached;
        let e = s.epoch;
        s.scare(e, 1, 0, DAY, Scare::SevereScare);
        assert_eq!((s.score_centi, s.tier), (7800, Tier::Attached));
        assert_eq!(s.snapshot_at(2_000).defensive_tier, Tier::Wary);
        for i in 0..=60 {
            s.heartbeat(e, true, 71 * H - QUIET_MS + i * 30_000, DAY + 2);
        }
        assert_eq!(s.score_centi, 7850);
        s.tick(e, 72 * H, DAY + 3);
        assert_eq!((s.score_centi, s.snapshot().phase), (7850, Phase::Repair));
        s.care(e, 2, 72 * H, DAY + 3, Care::Feed);
        assert_eq!(s.score_centi, 8000);
        assert_eq!(s.snapshot().recent[0].bonuses, vec![Reason::RepairFeed]);
        let mut s = reopen(&s);
        assert!(!s.care(e, 2, 73 * H, DAY + 3, Care::Feed));
        s.care(e, 3, 73 * H, DAY + 3, Care::Feed);
        assert_eq!(s.score_centi, 8100);
        s.touch(e, 4, 96 * H, DAY + 4);
        s.touch(e, 5, 120 * H, DAY + 5);
        assert_eq!(s.snapshot_at(144 * H).phase, Phase::Waiting);
        s.tick(e, 144 * H, DAY + 6);
        assert_eq!(s.snapshot().phase, Phase::Calm);
    }

    #[test]
    fn repair_does_not_use_offline_or_pre_cooldown_days() {
        let mut s = active();
        let e = s.epoch;
        s.scare(e, 1, 0, DAY, Scare::ForcedContact);
        s.touch(e, 2, D, DAY + 1);
        s.touch(e, 3, 2 * D, DAY + 2);
        s.tick(e, 6 * D, DAY + 6);
        let view = s.snapshot();
        assert_eq!((view.phase, view.progress), (Phase::Waiting, 0.5));
        s.touch(e, 4, 6 * D, DAY + 6);
        s.tick(e, 7 * D, DAY + 7);
        assert_eq!(s.snapshot().progress, 0.5);
        s.touch(e, 5, 7 * D, DAY + 7);
        s.tick(e, 8 * D, DAY + 8);
        assert_eq!(s.snapshot().progress, 0.75);
        s.tick(e, 11 * D, DAY + 11);
        assert_eq!(s.snapshot().progress, 0.75);
    }

    #[test]
    fn calendar_boundaries_and_cross_day_controls_are_independent() {
        assert!(adjacent(20261231, 20270101));
        assert!(adjacent(20280229, 20280301));
        assert!(!adjacent(20280228, 20280301));
        let mut s = active();
        s.set_options(true, true, 0);
        let e = s.epoch;
        for d in 0..5 {
            s.touch(e, d + 1, d * D, DAY + d as i32);
        }
        assert_eq!(s.score_centi, 4700);
        assert_eq!(s.snapshot().recent[1].bonuses, vec![Reason::StableThree]);
        s.set_options(false, false, 5 * D);
        let e = s.epoch;
        assert!(!s.scare(e, 1, 5 * D, DAY + 5, Scare::RapidPoke));
        assert!(s.scare(e, 6, 5 * D, DAY + 5, Scare::RapidPoke));
        s.tick(e, 15 * D, DAY + 15);
        assert_eq!(s.score_centi, 4400);
        assert_eq!(s.snapshot().phase, Phase::Waiting);
        for i in 0..=180 {
            s.heartbeat(e, true, 15 * D + i * 30_000, DAY + 15);
        }
        assert_eq!(s.snapshot().phase, Phase::Calm);
    }

    #[test]
    fn signals_use_exact_edges_and_clamped_response_times() {
        let mut s = active();
        s.set_sensitivity(Sensitivity::Low);
        s.scare(s.epoch, 1, 0, DAY, Scare::SuddenMotion);
        assert_eq!(s.score_centi, 3700);
        for (at, phase) in [(1199, Phase::Startled), (1200, Phase::Early),
            (6 * H - 1, Phase::Early), (6 * H, Phase::Middle),
            (24 * H * 7 / 10, Phase::Late), (24 * H, Phase::Repair),
            (96 * H, Phase::Waiting)] {
            assert_eq!(s.snapshot_at(at).phase, phase);
        }
        assert_eq!(s.frame_at(0, 1.).delay_ms, 0);
        assert_eq!(s.frame_at(1200, 1.1).delay_ms, 1200);
        assert_eq!(s.frame_at(24 * H, 1.).ear_fold, 0.58);
        for tier in TIERS {
            for phase in [Phase::Calm, Phase::Startled, Phase::Early, Phase::Middle, Phase::Late] {
                let frame = channels(tier, phase);
                assert!(frame[0] >= 0. && frame[0] <= 1.);
                assert!(frame[1] >= 1. && frame[1] <= 1.55);
                assert!(frame[2] > 0. && frame[3].abs() <= 1. && frame[4] > 0.);
            }
        }
    }

    #[test]
    fn feeding_and_play_share_one_interval_and_do_not_refund_the_budget() {
        let mut s = active();
        let e = s.epoch;
        assert!(s.care(e, 1, 0, DAY, Care::Play));
        assert!(s.care(e, 2, QUIET_MS - 1, DAY, Care::Feed));
        assert_eq!(s.score_centi, 4200);
        assert!(s.care(e, 3, QUIET_MS, DAY, Care::Feed));
        assert_eq!(s.score_centi, 4300);
        assert!(s.snapshot().recent[0].limited);
        s.scare(e, 4, H, DAY, Scare::RapidPoke);
        s.touch(e, 5, H + 1, DAY);
        assert_eq!(s.score_centi, 4000);
    }

    #[test]
    fn local_history_keeps_actual_clipped_changes_but_dto_does_not() {
        let mut s = active();
        let e = s.epoch;
        s.care(e, 1, 100, DAY, Care::Feed);
        s.care(e, 2, QUIET_MS + 100, DAY, Care::Play);
        s.scare(e, 3, H, DAY, Scare::RapidPoke);
        s.touch(e, 4, H + 10, DAY);
        let stored = serde_json::to_value(&s).unwrap();
        for (i, delta) in [0, -300, 100, 200].into_iter().enumerate() {
            assert_eq!(stored["recent"][i]["audit"]["deltaCenti"], delta);
            assert_eq!(stored["recent"][i]["audit"]["epoch"], e);
            assert_eq!(stored["recent"][i]["audit"]["ruleVersion"], 2);
        }
        let public = serde_json::to_value(s.snapshot()).unwrap();
        assert!(public["recent"][0].get("audit").is_none());
        assert!(public["recent"][0].get("scoreCenti").is_none());
        reopen(&s);
    }

    #[test]
    fn late_bottom_receipts_and_stale_epochs_do_not_consume_the_signal() {
        let mut s = active();
        s.tick(s.epoch, 42 * D, 20270112);
        for i in 0..=60 {
            s.heartbeat(s.epoch, true, 42 * D + i * 30_000, 20270112);
        }
        let at = 42 * D + QUIET_MS;
        assert!(!s.bottom_ack(s.epoch, at - 1));
        assert!(!s.bottom_ack(s.epoch, at + 2800));
        assert!(s.bottom_ack(s.epoch, at + 500));
        assert!(!s.bottom_ack(s.epoch, at + 700));
    }

    #[test]
    fn settings_and_clock_rollback_never_duplicate_a_real_event() {
        let mut s = active();
        s.set_sensitivity(Sensitivity::High);
        let e = s.epoch;
        s.scare(e, 1, H, DAY, Scare::RapidPoke);
        assert_eq!(s.score_centi, 3625);
        assert!(!s.scare(e, 2, H - 1, DAY, Scare::RapidPoke));
        assert!(s.scare(e, 2, H + 1, DAY, Scare::RapidPoke));
        assert_eq!(s.score_centi, 3400);
        assert!(s.scare(e, 3, H + 2, DAY, Scare::RapidPoke));
        assert_eq!(s.score_centi, 3287);
        s.set_paused(true, 2 * H);
        let frozen = s.snapshot_at(2 * H).phase;
        assert_eq!(s.snapshot_at(500 * H).phase, frozen);
        s.set_enabled(false, 12 * H);
        s.set_enabled(true, 14 * H);
        assert!(s.paused);
        s.set_paused(false, 16 * H);
        assert_eq!(s.snapshot_at(16 * H).phase, frozen);
        assert!(!s.scare(e, 4, 16 * H, DAY, Scare::SevereScare));
        assert!(s.validate());
    }

    #[test]
    fn preview_contract_matches_native_signals() {
        // Offline previews use fixed, score-free frames. Verify them against live calculations.
        let mut frames = serde_json::Map::new();
        let mut state = active();
        let mut capture = |state: &TrustState, now| {
            let frame = state.snapshot_at(now);
            let key = if frame.phase == Phase::Calm {
                serde_json::to_value(frame.tier).unwrap()
            } else {
                serde_json::to_value(frame.phase).unwrap()
            };
            frames.insert(key.as_str().unwrap().to_owned(), serde_json::json!({
                "tier": frame.tier, "phase": frame.phase, "progress": frame.progress,
                "signals": frame.signals
            }));
        };
        for tier in TIERS {
            state.tier = tier;
            capture(&state, 0);
        }
        state.tier = Tier::Accepted;
        state.episode = Some(Episode { until: 12*H, best: 2, ..Episode::default() });
        for now in [2*H, 6*H, 10*H, 12*H + REPAIR_MS*65/100, 12*H + REPAIR_MS] {
            capture(&state, now);
        }

        let stored: serde_json::Value = serde_json::from_str(include_str!("../../src/trust-previews.json")).unwrap();
        assert_eq!(stored.as_object().unwrap().len(), frames.len());
        for (name, expected) in frames {
            let preview = &stored[&name];
            assert_eq!(preview["tier"], expected["tier"]);
            assert_eq!(preview["phase"], expected["phase"]);
            let near = |a: &serde_json::Value, b: &serde_json::Value| {
                assert!((a.as_f64().unwrap() - b.as_f64().unwrap()).abs() < 1e-6, "{name}: {a} vs {b}");
            };
            near(&preview["progress"], &expected["progress"]);
            for (key, value) in expected["signals"].as_object().unwrap() {
                near(&preview["signals"][key], value);
            }
        }
    }
}
