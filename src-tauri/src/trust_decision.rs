//! Worker-only decision policy. The caller supplies verified elapsed time, day,
//! entropy and gates, then commits the mutated state (even on a missed draw)
//! in the same transaction as the relationship. Never send this state to JS.
use serde::{Deserialize, Serialize};

const MINUTE: u32 = 60_000;
const SLOT: u32 = 5 * MINUTE;
const TTL_MS: u64 = 5_000;
// round(2^32 * (1 - (1 - hourly_p)^(1/12))). No platform-specific libm.
const PROBE_RATE: u32 = 10_887_951;
const NEUTRAL_RATE: u32 = 57_775_672;
const CLOSE_RATE: u32 = 70_444_263;
const ATTACHED_RATE: u32 = 151_448_554;
const ALGORITHM_VERSION: u8 = 1;
const AMBIENT_ACTIONS: [(&str, u64); 6] = [
    ("paw", 30), ("yawn", 20), ("chase", 15),
    ("knead", 12), ("blink", 18), ("belly", 5),
];

#[derive(Clone, Copy, Debug, Default)]
pub struct DecisionInput {
    pub epoch: u64,
    pub day: i64, // monotonically increasing relationship day, not UTC date
    pub now_ms: u64,
    /// 0 on wake, clock discontinuity or missing evidence. Never catch up.
    pub elapsed_ms: u32,
    /// OS entropy on first use of the day; subsequent values are ignored.
    pub seed: u64,
    pub tier: u8, // 0 wary ... 4 attached
    pub enabled: bool,
    pub allow_approach: bool,
    /// Explicit relationship opt-out only. Use a separate, session-only state.
    pub neutral: bool,
    pub locked: bool,
    /// False on unavailable storage/bridge, stale snapshot or privacy block.
    pub ready: bool,
    pub stable: bool,
    pub visible: bool,
    pub present: bool,
    pub quiet: bool,
    pub busy: bool,
    /// Caller excludes unavailable assets and chase unless an in-window pointer exists.
    /// Bits 0..5: paw, yawn, chase, knead, blink, belly.
    pub ambient_mask: u8,
    /// Carry only the previous display time when switching scheduling modes.
    pub last_approach_ms: Option<u64>,
}

impl DecisionInput {
    fn available(&self) -> bool {
        self.enabled && self.ready && !self.locked && self.visible && self.present
            && !self.quiet && !self.busy && (self.neutral || self.tier <= 4)
    }

    fn can_approach(&self) -> bool {
        self.available() && self.allow_approach && (self.neutral || (self.stable && self.tier >= 2))
    }

    fn ambient(&self) -> u8 {
        if self.neutral { 0 } else { self.ambient_mask & if self.stable { 63 } else { 16 } }
    }

    fn allows(&self, kind: &str) -> bool {
        match kind {
            "neutral" => self.neutral && self.can_approach(),
            "probe" => !self.neutral && self.tier == 2 && self.can_approach(),
            "approach" => !self.neutral && self.tier == 3 && self.can_approach(),
            "lean" => !self.neutral && self.tier == 4 && self.can_approach(),
            _ => self.available() && AMBIENT_ACTIONS.iter().enumerate().any(|(j, &(action, _))| {
                kind == action && self.ambient() & (1 << j) != 0
            }),
        }
    }
}

/// For a topic candidate, require a fresh MemoryView and a current positive
/// store.topic_allowed check twice: at selection and immediately before display.
/// A stale, unavailable, suppressed or unknown topic must never be inferred.
pub fn may_suggest(
    input: &DecisionInput, revision: u64, memory_as_of: Option<u64>, topic_allowed: bool,
) -> bool {
    input.available() && !input.neutral && input.stable && input.allow_approach
        && memory_as_of == Some(revision) && topic_allowed
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Intent {
    pub epoch: u64,
    pub id: String,
    pub kind: String,
    pub expires_at_ms: u64,
}

#[derive(Clone, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
struct Pcg32 {
    initial_state: u64,
    state: u64,
    inc: u64,
    draw_index: u64,
    slot_id: u64,
}

impl Pcg32 {
    // PCG-XSH-RR 64/32, with the reference two-step seeding sequence.
    fn new(seed: u64, sequence: u64) -> Self {
        let mut p = Self { inc: (sequence << 1) | 1, ..Self::default() };
        p.step();
        p.state = p.state.wrapping_add(seed);
        p.step();
        p.initial_state = p.state;
        p
    }

    fn step(&mut self) {
        self.state = self.state.wrapping_mul(6364136223846793005).wrapping_add(self.inc);
    }

    fn draw(&mut self) -> u32 {
        let old = self.state;
        self.step();
        self.draw_index += 1;
        let bits = (((old >> 18) ^ old) >> 27) as u32;
        bits.rotate_right((old >> 59) as u32)
    }

    fn slot(&mut self) -> u32 {
        self.slot_id += 1;
        self.draw()
    }
}

#[derive(Clone, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct DecisionState {
    algorithm_version: u8,
    day: Option<i64>,
    epoch: u64,
    probe: Pcg32,
    approach: Pcg32,
    ambient: Pcg32,
    jitter: Pcg32,
    neutral: Pcg32,
    last_jitter: u32,
    probe_ms: u32,
    approach_eligible_ms: u32,
    ambient_ms: u32,
    neutral_ms: u32,
    probe_shown: bool,
    shown_count: u32,
    last_tick_ms: Option<u64>,
    last_approach_ms: Option<u64>,
    // Only remember a motion the visible renderer actually acknowledged.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    last_ambient: Option<u8>,
    reserved_intent: Option<Intent>,
}

impl DecisionState {
    fn accepts(&self, epoch: u64, day: i64) -> bool {
        epoch >= self.epoch && self.day.is_none_or(|stored| {
            self.algorithm_version == ALGORITHM_VERSION && day >= stored
        })
    }

    fn open_day(&mut self, epoch: u64, day: i64, seed: u64) {
        if self.day != Some(day) {
            let mixed = seed ^ (day as u64).wrapping_mul(0x9E3779B97F4A7C15);
            *self = Self {
                algorithm_version: ALGORITHM_VERSION, day: Some(day), epoch,
                probe: Pcg32::new(mixed, 1), approach: Pcg32::new(mixed, 2),
                ambient: Pcg32::new(mixed, 3), jitter: Pcg32::new(mixed, 4),
                neutral: Pcg32::new(mixed, 5),
                last_approach_ms: self.last_approach_ms, last_ambient: self.last_ambient,
                ..Self::default()
            };
        }
        self.advance_epoch(epoch);
    }

    fn advance_epoch(&mut self, epoch: u64) {
        if self.epoch != epoch {
            self.cancel();
            self.epoch = epoch;
            self.last_tick_ms = None;
            self.jitter.slot_id = 0;
        }
    }

    /// gesture_id is a strictly increasing, nonzero sequence within the epoch.
    pub fn jitter(&mut self, epoch: u64, day: i64, seed: u64, gesture_id: u64) -> f32 {
        if gesture_id == 0 || !self.accepts(epoch, day) { return 1.0; }
        self.open_day(epoch, day, seed);
        if gesture_id < self.jitter.slot_id { return 1.0; }
        if gesture_id > self.jitter.slot_id {
            self.jitter.slot_id = gesture_id;
            self.last_jitter = self.jitter.draw();
        }
        self.response_jitter(epoch)
    }

    pub fn response_jitter(&self, epoch: u64) -> f32 {
        if self.epoch != epoch || self.jitter.slot_id == 0 { return 1.0; }
        (0.9 + (self.last_jitter as f64 / u32::MAX as f64) * 0.2) as f32
    }

    pub fn last_approach_ms(&self) -> Option<u64> { self.last_approach_ms }

    pub fn cancel(&mut self) { self.reserved_intent = None; }

    /// Query, don't replay, on a lost transport response.
    pub fn current(&self, epoch: u64, now_ms: u64) -> Option<Intent> {
        self.reserved_intent.as_ref().filter(|x| {
            self.epoch == epoch && x.epoch == epoch && now_ms < x.expires_at_ms
                && now_ms >= x.expires_at_ms.saturating_sub(TTL_MS)
        }).cloned()
    }

    /// Only an actual visible start from the main renderer can consume a quota.
    pub fn ack(&mut self, epoch: u64, id: &str, now_ms: u64) -> bool {
        let Some(x) = self.current(epoch, now_ms) else { return false };
        if x.id != id { return false; }
        self.cancel();
        match x.kind.as_str() {
            "probe" => self.probe_shown = true,
            "approach" | "lean" => self.shown_count += 1,
            "neutral" => (),
            _ => {
                self.last_ambient = AMBIENT_ACTIONS.iter()
                    .position(|&(kind, _)| kind == x.kind).map(|index| index as u8)
                    .or(self.last_ambient);
                return true; // daily motion has no approach budget
            }
        }
        self.last_approach_ms = Some(now_ms);
        true
    }

    /// One checked worker heartbeat, at most one reservation. The worker must
    /// also cancel immediately on visibility, activity or permission changes.
    pub fn tick(&mut self, i: &DecisionInput) -> Option<Intent> {
        if !self.accepts(i.epoch, i.day) { return None; }
        if !i.available() || !(1..=45_000).contains(&i.elapsed_ms)
            || (!i.can_approach() && i.ambient() == 0) {
            self.advance_epoch(i.epoch);
            self.cancel();
            self.last_tick_ms = None;
            return None;
        }
        self.open_day(i.epoch, i.day, i.seed);
        if self.reserved_intent.as_ref().is_some_and(|x| !i.allows(&x.kind)) {
            self.cancel();
        }
        let mut credit = i.elapsed_ms.min(30_000);
        if let Some(last) = self.last_tick_ms {
            if i.now_ms < last { return None; }
            if i.now_ms == last { return self.current(i.epoch, i.now_ms); }
            let gap = i.now_ms - last;
            if gap > 45_000 {
                self.last_tick_ms = Some(i.now_ms);
                self.cancel();
                return None;
            }
            credit = credit.min(gap as u32);
        }
        self.last_tick_ms = Some(i.now_ms);
        if self.current(i.epoch, i.now_ms).is_some() { return None; }
        self.cancel();
        let approach = self.try_approach(i, credit);
        let daily = self.try_ambient(i, credit);
        let (kind, slot) = approach.or(daily)?;
        let intent = Intent {
            epoch: i.epoch,
            id: format!("{}:{}:{kind}:{slot}:{}", i.epoch, i.day, i.now_ms),
            kind: kind.to_owned(),
            expires_at_ms: i.now_ms.saturating_add(TTL_MS),
        };
        self.reserved_intent = Some(intent.clone());
        Some(intent)
    }

    fn try_approach(&mut self, i: &DecisionInput, credit: u32) -> Option<(&'static str, u64)> {
        if !i.can_approach() { return None; }
        let gap_minutes = if i.neutral || i.tier == 3 { 45 } else if i.tier == 4 { 30 } else { 0 };
        let last = self.last_approach_ms.max(i.last_approach_ms);
        let credit = last.map_or(credit, |last| {
            let after = last.saturating_add((gap_minutes * MINUTE) as u64);
            i.now_ms.saturating_sub(after).min(credit as u64) as u32
        });
        if i.neutral {
            return (due(&mut self.neutral_ms, credit, SLOT) && self.neutral.slot() < NEUTRAL_RATE)
                .then_some(("neutral", self.neutral.slot_id));
        }
        if i.tier == 2 {
            return (!self.probe_shown && due(&mut self.probe_ms, credit, SLOT)
                && self.probe.slot() < PROBE_RATE).then_some(("probe", self.probe.slot_id));
        }
        if !due(&mut self.approach_eligible_ms, credit, SLOT) { return None; }
        let (kind, rate, threshold) = match (i.tier, self.shown_count) {
            (3, 0) => ("approach", CLOSE_RATE, Some(120)),
            (3, _) => ("approach", CLOSE_RATE, None),
            (4, 0) => ("lean", ATTACHED_RATE, Some(90)),
            (4, 1) => ("lean", ATTACHED_RATE, Some(240)),
            _ => ("lean", ATTACHED_RATE, None),
        };
        let roll = self.approach.slot();
        // In the final four slots, choose uniformly among remaining opportunities.
        // Unconfirmed offers never erase the deficit, even after the deadline.
        let minimum = threshold.is_some_and(|minutes| {
            let left = (minutes * MINUTE).saturating_sub(self.approach_eligible_ms) / SLOT;
            left <= 3 && (roll as u64) * (left as u64 + 1) < 1u64 << 32
        });
        (minimum || roll < rate).then_some((kind, self.approach.slot_id))
    }

    fn try_ambient(&mut self, i: &DecisionInput, credit: u32) -> Option<(&'static str, u64)> {
        let mut mask = i.ambient();
        if mask.count_ones() > 1 {
            if let Some(bit) = self.last_ambient.and_then(|index| 1_u8.checked_shl(index.into())) {
                mask &= !bit;
            }
        }
        if mask == 0 || !due(&mut self.ambient_ms, credit, 2 * SLOT) { return None; }
        let permille = [135u64, 195, 255, 300, 300][i.tier as usize];
        if self.ambient.slot() as u64 * 1000 >= permille << 32 { return None; }
        let allowed = AMBIENT_ACTIONS.into_iter().enumerate()
            .filter(|(index, _)| mask & (1 << index) != 0)
            .map(|(_, action)| action);
        let total: u64 = allowed.clone().map(|(_, weight)| weight).sum();
        let mut at = (self.ambient.draw() as u64 * total) >> 32;
        for (kind, weight) in allowed {
            if at < weight { return Some((kind, self.ambient.slot_id)); }
            at -= weight;
        }
        None
    }
}

fn due(earned: &mut u32, credit: u32, period: u32) -> bool {
    let before = *earned / period;
    *earned = earned.saturating_add(credit);
    *earned / period > before
}

#[cfg(test)]
mod tests {
    use super::*;

    // A fake worker heartbeat; no system clock or UI state is consulted.
    fn input(tier: u8) -> DecisionInput {
        DecisionInput {
            epoch: 1, day: 42, seed: 7, tier, enabled: true, ready: true,
            allow_approach: true, visible: true, present: true, stable: true,
            now_ms: 1_700_000_000_000, elapsed_ms: 30_000, ..Default::default()
        }
    }

    fn advance(s: &mut DecisionState, i: &mut DecisionInput, count: usize) -> Vec<Intent> {
        (0..count).filter_map(|_| { i.now_ms += 30_000; s.tick(i) }).collect()
    }

    #[test]
    fn month_of_ambient_displays_varies_across_restarts_and_respects_availability() {
        use std::collections::HashSet;
        let (mut s, mut i) = (DecisionState::default(), input(3));
        i.allow_approach = false;
        i.ambient_mask = 63;
        let mut previous = None;
        let mut shown = 0;
        let mut unique = HashSet::new();
        for day in 0..30 {
            i.day = 42 + day;
            if day == 7 || day == 15 {
                s = serde_json::from_slice(&serde_json::to_vec(&s).unwrap()).unwrap();
            }
            for segment in 0..480 {
                i.now_ms += 30_000;
                i.busy = segment % 41 == 0;
                if let Some(intent) = s.tick(&i) {
                    assert!(!i.busy);
                    if segment % 17 == 0 {
                        s.cancel(); // an unpainted reservation does not count
                        continue;
                    }
                    assert_ne!(previous.as_deref(), Some(intent.kind.as_str()), "repeat on day {day}, segment {segment}");
                    assert!(s.ack(i.epoch, &intent.id, i.now_ms));
                    assert!(!s.ack(i.epoch, &intent.id, i.now_ms));
                    unique.insert(intent.kind.clone());
                    previous = Some(intent.kind);
                    shown += 1;
                }
            }
            i.now_ms += 20 * 60 * 60_000; // no offered actions during the unobserved gap
        }
        assert!(shown >= 50 && unique.len() >= 5, "{shown}, {unique:?}");
        i.ambient_mask = 16;
        assert!(advance(&mut s,&mut i,480).iter().any(|x| x.kind == "blink"));
    }


    #[test]
    fn pcg32_reference_and_five_minute_rates() {
        let mut rng = Pcg32::new(42, 54);
        assert_eq!([rng.draw(), rng.draw(), rng.draw()], [0xa15c02b7, 0x7b47f409, 0xba1d3330]);
        assert_eq!(rng.draw_index, 3);
        for (rate, target) in [(PROBE_RATE, 0.03), (CLOSE_RATE, 0.18),
                              (ATTACHED_RATE, 0.35), (NEUTRAL_RATE, 0.15)] {
            let hourly = 1. - (1. - rate as f64 / 4294967296.).powi(12);
            assert!((hourly - target).abs() < 1e-8);
        }
    }

    #[test]
    fn denied_ticks_never_earn_a_slot_or_a_deferred_draw() {
        let base = input(4);
        for mut i in [
            DecisionInput { enabled: false, ..base }, DecisionInput { locked: true, ..base },
            DecisionInput { visible: false, ..base }, DecisionInput { present: false, ..base },
            DecisionInput { quiet: true, ..base }, DecisionInput { busy: true, ..base },
            DecisionInput { stable: false, ..base }, DecisionInput { ready: false, ..base },
            DecisionInput { allow_approach: false, ..base }, DecisionInput { tier: 1, ..base },
            DecisionInput { elapsed_ms: 0, ..base }, DecisionInput { elapsed_ms: 45_001, ..base },
        ] {
            let mut s = DecisionState::default();
            assert!(advance(&mut s, &mut i, 500).is_empty());
            let mut active = DecisionInput { now_ms: i.now_ms, ..base };
            assert!(advance(&mut s, &mut active, 9).is_empty());
            assert_eq!(s.approach.draw_index, 0);
            advance(&mut s, &mut active, 1);
            assert_eq!(s.approach.draw_index, 1);
        }
    }

    #[test]
    fn late_callback_skips_catchup_and_preserves_earned_seconds() {
        let (mut s, mut i) = (DecisionState::default(), input(4));
        advance(&mut s, &mut i, 9);
        i.now_ms += 7_200_000;
        assert_eq!(s.tick(&i), None);
        assert_eq!(s.approach.draw_index, 0);
        advance(&mut s, &mut i, 1);
        assert_eq!(s.approach.draw_index, 1);
        let before = s.clone();
        s.tick(&i);
        assert_eq!(s, before);
    }

    #[test]
    fn high_tiers_offer_minimums_but_charge_only_first_live_visible_receipt() {
        for (tier, half_minutes, kind) in [(3, 240, "approach"), (4, 180, "lean")] {
            let (mut s, mut i) = (DecisionState::default(), input(tier));
            let intents = advance(&mut s, &mut i, half_minutes);
            let last = intents.last().expect("missing minimum");
            assert_eq!(last.kind, kind);
            assert_eq!(s.shown_count, 0);
            assert_eq!(s.current(i.epoch, i.now_ms).as_ref(), Some(last));
            assert!(!s.ack(0, &last.id, i.now_ms));
            assert!(!s.ack(i.epoch, "wrong", i.now_ms));
            assert!(!s.ack(i.epoch, &last.id, i.now_ms - 1));
            assert!(s.ack(i.epoch, &last.id, i.now_ms));
            assert!(!s.ack(i.epoch, &last.id, i.now_ms));
            assert_eq!(s.shown_count, 1);
            i.tier = 4;
            assert!(advance(&mut s, &mut i, 60).is_empty());
            let next = advance(&mut s, &mut i, 480 - half_minutes);
            let second = next.last().expect("second minimum");
            assert!(s.ack(i.epoch, &second.id, i.now_ms));
            assert_eq!(s.shown_count, 2);
        }
    }

    #[test]
    fn cancellation_expiry_and_epoch_fence_never_spend_minimums() {
        let (mut s, mut i) = (DecisionState::default(), input(3));
        let offer = advance(&mut s, &mut i, 240).pop().unwrap();
        assert_eq!(s.current(1, offer.expires_at_ms), None);
        assert!(!s.ack(1, &offer.id, offer.expires_at_ms));
        let again = advance(&mut s, &mut i, 10).pop().unwrap();
        assert_ne!(offer.id, again.id);
        i.epoch = 2;
        i.locked = true;
        s.tick(&i);
        assert!(!s.ack(1, &again.id, i.now_ms));
        i.epoch = 1;
        i.locked = false;
        assert!(advance(&mut s, &mut i, 50).is_empty());
        assert_eq!(s.shown_count, 0);
    }

    #[test]
    fn probe_is_once_per_visible_day_and_never_spends_a_high_tier_offer() {
        let (mut s, mut i) = (DecisionState::default(), input(2));
        i.seed = 63; // PCG v1: first roll 723416, below the 3%/hour cutoff.
        advance(&mut s, &mut i, 10);
        let intent = s.current(1, i.now_ms).unwrap();
        assert_eq!(intent.kind, "probe");
        assert!(s.ack(1, &intent.id, i.now_ms));
        assert!(advance(&mut s, &mut i, 800).is_empty());
        assert_eq!(s.probe.draw_index, 1);
        assert_eq!(s.shown_count, 0);
        i.day += 1;
        advance(&mut s, &mut i, 10);
        assert!(!s.probe_shown);
        assert_eq!(s.probe.draw_index, 1);
    }

    #[test]
    fn memory_gate_rejects_stale_or_suppressed_candidates_on_each_check() {
        let mut i = input(3);
        assert!(may_suggest(&i, 8, Some(8), true));
        assert!(!may_suggest(&i, 8, Some(8), false));
        assert!(!may_suggest(&i, 8, Some(7), true));
        assert!(!may_suggest(&i, 8, None, true));
        i.neutral = true;
        assert!(!may_suggest(&i, 8, Some(8), true));
        i.neutral = false;
        i.quiet = true;
        assert!(!may_suggest(&i, 8, Some(8), true));
    }

    #[test]
    fn ambient_is_filtered_and_does_not_change_the_approach_stream() {
        let (mut s, mut i) = (DecisionState::default(), input(4));
        let mut plain = s.clone();
        let mut no_ambient = i;
        i.ambient_mask = 16;
        let both = advance(&mut s, &mut i, 480);
        let approach = advance(&mut plain, &mut no_ambient, 480);
        assert!(both.iter().any(|x| x.kind == "blink"));
        assert_eq!(both.into_iter().filter(|x| x.kind != "blink").collect::<Vec<_>>(), approach);
        i.stable = false;
        i.ambient_mask = 63;
        let defensive = advance(&mut s, &mut i, 480);
        assert!(!defensive.is_empty());
        assert!(defensive.iter().all(|x| x.kind == "blink"));
    }

    #[test]
    fn neutral_has_its_own_stream_no_quota_and_respects_prior_display() {
        let (mut s, mut i) = (DecisionState::default(), input(4));
        i.neutral = true;
        i.last_approach_ms = Some(i.now_ms);
        assert!(advance(&mut s, &mut i, 90).is_empty());
        let slots = advance(&mut s, &mut i, 1440);
        assert!(slots.iter().all(|x| x.kind == "neutral"));
        assert_eq!(s.approach.draw_index, 0);
        assert_eq!(s.neutral.draw_index, 144);
        assert_eq!(s.shown_count, 0);
    }

    #[test]
    fn a_new_block_cancels_the_pending_action_even_if_other_actions_remain_enabled() {
        for block in ["stable", "approach", "downgrade"] {
            let (mut s, mut i) = (DecisionState::default(), input(3));
            i.ambient_mask = 16;
            let offer = advance(&mut s, &mut i, 240).pop().unwrap();
            match block {
                "stable" => i.stable = false,
                "approach" => i.allow_approach = false,
                _ => i.tier = 2,
            }
            assert!(s.tick(&i).is_none());
            assert!(!s.ack(i.epoch, &offer.id, i.now_ms));
            assert_eq!(s.shown_count, 0);
        }
        let (mut s, mut i) = (DecisionState::default(), input(1));
        i.ambient_mask = 4;
        i.seed = 8;
        let offer = advance(&mut s, &mut i, 20).pop().unwrap();
        assert_eq!(offer.kind, "chase");
        i.ambient_mask = 16;
        assert!(s.tick(&i).is_none());
        assert!(!s.ack(i.epoch, &offer.id, i.now_ms));
    }

    #[test]
    fn new_epoch_can_restart_the_gesture_sequence_after_an_off_tick() {
        let (mut s, mut i) = (DecisionState::default(), input(3));
        s.jitter(i.epoch, i.day, i.seed, 9);
        i.epoch += 1;
        i.enabled = false;
        s.tick(&i);
        s.jitter(i.epoch, i.day, i.seed, 1);
        assert_eq!(s.jitter.draw_index, 2);
    }

    #[test]
    fn confirmed_neutral_motion_does_not_consume_the_relationship_minimum() {
        let (mut s, mut i) = (DecisionState::default(), input(0));
        i.neutral = true;
        i.seed = 9;
        let intent = advance(&mut s, &mut i, 10).pop().unwrap();
        assert_eq!(intent.kind, "neutral");
        assert!(s.ack(i.epoch, &intent.id, i.now_ms));
        assert_eq!(s.shown_count, 0);
        assert_eq!(s.last_approach_ms(), Some(i.now_ms));
        assert!(advance(&mut s, &mut i, 90).is_empty());
        assert_eq!(s.neutral.draw_index, 1);
    }

    #[test]
    fn serialized_restart_matches_seeds_slots_budget_reservation_and_display_receipts() {
        let mut i = DecisionInput {
            epoch: 71, day: 20261213, now_ms: 1_700_000_000_000, seed: 53, tier: 4,
            elapsed_ms: 30_000, enabled: true, allow_approach: true, ready: true,
            stable: true, visible: true, present: true, ambient_mask: 63, ..Default::default()
        };
        let mut uninterrupted = DecisionState::default();
        let mut restored = DecisionState::default();
        for t in 1..=500 {
            i.now_ms += 30_000;
            let a = uninterrupted.tick(&i);
            restored=serde_json::from_slice(&serde_json::to_vec(&restored).unwrap()).unwrap();
            if t != 1 { i.seed += 1; }
            let b = restored.tick(&i);
            assert_eq!(a, b);
            assert_eq!(uninterrupted, restored);
            if let Some(x) = a {
                restored=serde_json::from_slice(&serde_json::to_vec(&restored).unwrap()).unwrap();
                assert_eq!(restored.current(i.epoch, i.now_ms).as_ref(), Some(&x));
                assert!(uninterrupted.ack(i.epoch, &x.id, i.now_ms));
                assert!(restored.ack(i.epoch, &x.id, i.now_ms));
                restored=serde_json::from_slice(&serde_json::to_vec(&restored).unwrap()).unwrap();
                assert!(!restored.ack(i.epoch, &x.id, i.now_ms));
            }
        }
    }

    #[test]
    fn jitter_is_independent_of_approach_draws_and_retry_safe() {
        let mut db = DecisionState::default();
        let v = db.jitter(4, 10, 12, 7);
        assert!((0.9..=1.1).contains(&v));
        let before = db.clone();
        assert_eq!(db.jitter(4, 10, 72, 7), v);
        assert_eq!(db, before);
        assert_eq!(db.jitter(3, 10, 32, 8), 1.0);
        assert_eq!(db, before);
        let mut restored: DecisionState = serde_json::from_slice(&serde_json::to_vec(&db).unwrap()).unwrap();
        assert_eq!(db.jitter(4, 10, 12, 8), restored.jitter(4, 10, 47, 8));
    }
}
