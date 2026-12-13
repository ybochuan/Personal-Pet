//! One civil-day authority per relationship. The worker persists ClockPref
//! with the reducer; elapsed-time guards and cooldowns remain independent.
use serde::{Deserialize, Serialize};

const DAY: u64 = 86_400_000;

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
struct Switch {
    zone: String,
    at_ms: u64,
    first_day_ms: u64,
}

#[derive(Clone, Default, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub(crate) struct ClockPref {
    zone: Option<String>,
    pending: Option<Switch>,
    dismissed: Vec<(String, String)>,
    hold_until_ms: u64,
    last_day: i32,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct ClockView {
    pub(crate) zone: Option<String>,
    pub(crate) system_zone: Option<String>,
    pub(crate) pending_zone: Option<String>,
    pub(crate) prompt: bool,
}

trait Calendar {
    fn system(&self) -> &str;
    fn date(&mut self, zone: &str, utc_ms: u64) -> Option<i32>;

    // Search UTC for the first civil date change. Adding 24h to local
    // midnight fails on DST days; local midnight may even be nonexistent.
    fn next_midnight(&mut self, zone: &str, mut lo: u64) -> Option<u64> {
        let day = self.date(zone, lo)?;
        let mut hi = lo.checked_add(2 * DAY)?;
        if self.date(zone, hi)? <= day { return None; }
        while hi - lo > 1 {
            let mid = lo + (hi - lo) / 2;
            if self.date(zone, mid)? > day { hi = mid; } else { lo = mid; }
        }
        Some(hi)
    }
}

impl ClockPref {
    /// Call on first enable, not merely on opening settings. Missing rules
    /// mean no usable day, never a fallback to UTC or the travel destination.
    pub(crate) fn day(&mut self, now_ms: u64) -> Option<i32> {
        self.sample(now_ms, &mut platform::current()?)
    }

    pub(crate) fn view(&self) -> ClockView {
        let current = self.zone.as_ref().and_then(|_| platform::current());
        self.status(current.as_ref().map(Calendar::system))
    }

    pub(crate) fn set_zone(&mut self, now_ms: u64, switch: bool) -> bool {
        platform::current().is_some_and(|mut c| self.choose(now_ms, switch, &mut c))
    }

    pub(crate) fn dismiss(&mut self) -> bool {
        self.pending.is_none() && platform::current().is_some_and(|c| self.ignore(c.system()))
    }

    fn status(&self, system: Option<&str>) -> ClockView {
        let prompt = self.pending.is_none() && self.hold_until_ms == 0
            && self.zone.as_deref().zip(system).is_some_and(|(old,new)| {
                old != new && !self.dismissed.iter().any(|(a,b)| a == old && b == new)
            });
        ClockView {
            zone: self.zone.clone(),
            system_zone: system.map(str::to_owned),
            pending_zone: self.pending.as_ref().map(|p| p.zone.clone()),
            prompt,
        }
    }

    fn ignore(&mut self, other: &str) -> bool {
        let Some(zone) = &self.zone else { return false };
        if zone == other || self.dismissed.iter().any(|(a,b)| a == zone && b == other) {
            return false;
        }
        self.dismissed.push((zone.clone(), other.to_owned()));
        true
    }

    fn sample(&mut self, now: u64, c: &mut impl Calendar) -> Option<i32> {
        let due = self.pending.as_ref().filter(|p| now >= p.at_ms);
        let zone = due.map(|p| p.zone.as_str()).or(self.zone.as_deref())
            .unwrap_or_else(|| c.system()).to_owned();
        let day = c.date(&zone, now)?;
        if let Some(p) = due {
            self.hold_until_ms = p.first_day_ms;
            self.pending = None;
        }
        self.zone = Some(zone);
        if now >= self.hold_until_ms {
            self.hold_until_ms = 0;
            self.last_day = self.last_day.max(day);
        }
        (self.last_day > 0).then_some(self.last_day)
    }

    fn choose(&mut self, now: u64, switch: bool, c: &mut impl Calendar) -> bool {
        if self.zone.is_none() || self.sample(now, c).is_none() { return false; }
        if !switch {
            if let Some(p) = self.pending.take() {
                self.ignore(&p.zone);
                return true;
            }
            return self.ignore(c.system());
        }
        let Some(old) = self.zone.as_deref() else { return false };
        if self.pending.is_some() || self.hold_until_ms != 0 || old == c.system() {
            return false;
        }
        let zone = c.system().to_owned();
        // Store both cutoffs at confirmation, not on the next wakeup. Starting
        // 1ms before the threshold includes an exact 24-hour midnight.
        let Some(at_ms) = c.next_midnight(old, now) else { return false };
        let Some(first_day_ms) = at_ms.checked_add(DAY - 1)
            .and_then(|t| c.next_midnight(&zone, t)) else { return false };
        self.pending = Some(Switch { zone, at_ms, first_day_ms });
        true
    }
}

pub(crate) fn utc_ms() -> Option<u64> { platform::utc_ms() }

#[cfg(windows)]
mod platform {
    use super::Calendar;
    use windows_sys::Win32::{
        Foundation::{FILETIME,SYSTEMTIME},
        System::{SystemInformation::GetSystemTime, Time::{
            EnumDynamicTimeZoneInformation, FileTimeToSystemTime, GetDynamicTimeZoneInformation,
            SystemTimeToFileTime, SystemTimeToTzSpecificLocalTimeEx,
            DYNAMIC_TIME_ZONE_INFORMATION as Zone, TIME_ZONE_ID_INVALID,
        }},
    };

    const UNIX_EPOCH_TICKS: u64 = 116_444_736_000_000_000;
    pub(super) fn utc_ms() -> Option<u64> {
        let mut sys = SYSTEMTIME::default();
        let mut ft = FILETIME::default();
        // SAFETY: Windows writes only to the two initialized stack records.
        unsafe {
            GetSystemTime(&mut sys);
            if SystemTimeToFileTime(&sys, &mut ft) == 0 { return None; }
        }
        let ticks = (u64::from(ft.dwHighDateTime) << 32) | u64::from(ft.dwLowDateTime);
        Some(ticks.checked_sub(UNIX_EPOCH_TICKS)? / 10_000)
    }

    fn key(info: &Zone) -> Option<String> {
        let name = &info.TimeZoneKeyName;
        let end = name.iter().position(|&u| u == 0)?;
        String::from_utf16(&name[..end]).ok().filter(|s| !s.is_empty())
    }

    pub(super) struct Windows {
        system: String,
        info: Zone,
        other: Option<(String,Zone)>,
    }
    pub(super) fn current() -> Option<Windows> {
        let mut info = Zone::default();
        // SAFETY: the output buffer is sized for one native dynamic zone record.
        if unsafe { GetDynamicTimeZoneInformation(&mut info) } == TIME_ZONE_ID_INVALID { return None; }
        Some(Windows {system:key(&info)?, info, other:None})
    }

    fn entry(index: u32) -> Option<Zone> {
        let mut info = Zone::default();
        // SAFETY: valid output record; an error or end of the list is not a zone.
        (unsafe { EnumDynamicTimeZoneInformation(index, &mut info) } == 0).then_some(info)
    }

    fn lookup(id: &str) -> Option<Zone> {
        // A full registry scan on every gesture is expensive while travelling.
        // Keep only an index hint on the worker, never the rules; always recheck
        // the ID so a Windows update reordering the list cannot rebind the cat.
        thread_local! {
            static HINT: std::cell::Cell<Option<u32>> = const { std::cell::Cell::new(None) };
        }
        if let Some(info) = HINT.get().and_then(entry) {
            if key(&info).as_deref() == Some(id) { return Some(info); }
        }
        for i in 0..=u32::MAX {
            let info = entry(i)?;
            if key(&info).as_deref() == Some(id) {
                HINT.set(Some(i));
                return Some(info);
            }
        }
        None
    }

    impl Windows {
        fn rules(&mut self, zone: &str) -> Option<&Zone> {
            if zone == self.system { return Some(&self.info); }
            // Resolve the pinned ID only when travelling. Cache it for this
            // decision, including every probe in the midnight search.
            if self.other.as_ref().is_none_or(|(id,_)| id != zone) {
                self.other = Some((zone.to_owned(), lookup(zone)?));
            }
            self.other.as_ref().map(|(_, rules)| rules)
        }
    }

    impl Calendar for Windows {
        fn system(&self) -> &str { &self.system }
        fn date(&mut self, zone: &str, utc_ms: u64) -> Option<i32> {
            let ticks = utc_ms.checked_mul(10_000)?.checked_add(UNIX_EPOCH_TICKS)?;
            let ft = FILETIME {dwLowDateTime:ticks as u32, dwHighDateTime:(ticks>>32) as u32};
            let (mut utc, mut local) = (SYSTEMTIME::default(), SYSTEMTIME::default());
            let rules = self.rules(zone)?;
            // SAFETY: input and output records are distinct and live for both calls.
            unsafe {
                if FileTimeToSystemTime(&ft,&mut utc) == 0
                    || SystemTimeToTzSpecificLocalTimeEx(rules,&utc,&mut local) == 0 {
                    return None;
                }
            }
            (local.wYear <= 9999).then(|| i32::from(local.wYear)*10000
                + i32::from(local.wMonth)*100 + i32::from(local.wDay))
        }
    }
}

#[cfg(not(windows))]
mod platform {
    pub(super) fn current() -> Option<Unsupported> { None }
    pub(super) fn utc_ms() -> Option<u64> { None }
    pub(super) struct Unsupported;
    impl super::Calendar for Unsupported {
        fn system(&self) -> &str { "" }
        fn date(&mut self, _: &str, _: u64) -> Option<i32> { None }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const H: u64 = 3_600_000;
    struct Fake(&'static str);
    impl Calendar for Fake {
        fn system(&self) -> &str { self.0 }
        fn date(&mut self, zone: &str, utc_ms: u64) -> Option<i32> {
            // April 1 at 00:00 UTC. Short and Long change offset at 02:00 on April 2.
            let offset = match zone {
                "Home" | "Same" => 0, "East" => 8, "West" => -8,
                "Short" => i64::from(utc_ms >= 26 * H),
                "Long" => -i64::from(utc_ms >= 26 * H),
                _ => return None,
            };
            let local = utc_ms as i64 + offset * H as i64;
            Some(20260401 + local.div_euclid(DAY as i64) as i32)
        }
    }

    fn reopen(pref: &ClockPref) -> ClockPref {
        serde_json::from_str(&serde_json::to_string(pref).unwrap()).unwrap()
    }

    #[test]
    fn travel_never_rebuckets_and_declines_are_per_pair_across_restarts() {
        let mut p = ClockPref::default();
        assert_eq!(p.sample(18*H, &mut Fake("Home")), Some(20260401));
        assert_eq!(p.sample(20*H, &mut Fake("East")), Some(20260401));
        assert!(p.status(Some("East")).prompt);
        assert!(p.choose(20*H, false, &mut Fake("East")));
        assert!(p.status(Some("West")).prompt);
        assert!(p.choose(20*H, false, &mut Fake("West")));
        let mut p = reopen(&p);
        assert!(!p.status(Some("East")).prompt);
        assert!(p.choose(21*H, true, &mut Fake("East")));
        assert!(p.choose(22*H, false, &mut Fake("East")));
        assert_eq!(p.sample(25*H, &mut Fake("East")), Some(20260402));
        assert_eq!(p.zone.as_deref(), Some("Home"));
        assert!(!p.status(Some("East")).prompt);
    }

    #[test]
    fn pending_switch_and_first_long_day_survive_restart_and_rollback() {
        let mut p = ClockPref::default();
        p.sample(18*H, &mut Fake("Home")).unwrap();
        assert!(p.choose(21*H, true, &mut Fake("East")));
        let mut p = reopen(&p);
        assert_eq!(p.status(Some("East")).pending_zone.as_deref(), Some("East"));
        assert_eq!(p.sample(24*H-1, &mut Fake("East")), Some(20260401));
        assert_eq!(p.zone.as_deref(), Some("Home"));
        assert_eq!(p.sample(24*H, &mut Fake("East")), Some(20260401));
        assert_eq!(p.zone.as_deref(), Some("East"));
        // First East midnight is only 16h after the switch. Wait until 64h UTC.
        let mut p = reopen(&p);
        for now in [40*H, 48*H, 64*H-1] {
            assert_eq!(p.sample(now, &mut Fake("East")), Some(20260401));
        }
        assert_eq!(p.sample(64*H, &mut Fake("East")), Some(20260404));
        assert_eq!(reopen(&p).sample(33*H, &mut Fake("East")), Some(20260404));
        assert_eq!(p.sample(88*H, &mut Fake("East")), Some(20260405));
    }

    #[test]
    fn offline_resume_uses_old_midnight_not_wakeup_and_exact_24h_qualifies() {
        let mut p = ClockPref::default();
        p.sample(20*H, &mut Fake("Home")).unwrap();
        assert!(p.choose(20*H, true, &mut Fake("West")));
        assert_eq!(reopen(&p).sample(56*H-1, &mut Fake("West")), Some(20260401));
        assert_eq!(reopen(&p).sample(56*H, &mut Fake("West")), Some(20260403));
        assert!(p.choose(21*H, false, &mut Fake("West")));
        assert!(p.choose(21*H, true, &mut Fake("Long")));
        assert_eq!(p.sample(48*H, &mut Fake("Long")), Some(20260401));
        assert_eq!(p.sample(49*H, &mut Fake("Long")), Some(20260403));
        let mut p = ClockPref::default();
        p.sample(20*H, &mut Fake("Home")).unwrap();
        assert!(p.choose(21*H, true, &mut Fake("Same")));
        assert_eq!(p.sample(48*H-1, &mut Fake("Same")), Some(20260401));
        assert_eq!(p.sample(48*H, &mut Fake("Same")), Some(20260403));
    }

    #[test]
    fn ordinary_dst_uses_midnight_not_a_24h_timer_and_never_prompts() {
        for (zone, boundary) in [("Short",47*H),("Long",49*H)] {
            let mut p = ClockPref::default();
            assert_eq!(p.sample(24*H, &mut Fake(zone)), Some(20260402));
            assert_eq!(p.sample(boundary-1, &mut Fake(zone)), Some(20260402));
            assert_eq!(p.sample(boundary, &mut Fake(zone)), Some(20260403));
            assert!(!p.status(Some(zone)).prompt);
        }
    }

    #[test]
    fn switching_from_a_dst_day_waits_for_its_real_end() {
        for (zone, boundary) in [("Short",47*H),("Long",49*H)] {
            let mut p=ClockPref::default();
            p.sample(25*H, &mut Fake(zone)).unwrap();
            assert!(p.choose(25*H,true,&mut Fake("Home")));
            p.sample(boundary-1,&mut Fake("Home")).unwrap();
            assert_eq!(p.zone.as_deref(),Some(zone));
            p.sample(boundary,&mut Fake("Home")).unwrap();
            assert_eq!(p.zone.as_deref(),Some("Home"));
        }
    }

    #[test]
    fn failed_conversions_do_not_repin_or_schedule() {
        let mut p = ClockPref::default();
        assert_eq!(p.sample(17*H,&mut Fake("Unknown")), None);
        assert_eq!(p, ClockPref::default());
        p.sample(20*H,&mut Fake("Home")).unwrap();
        let before=p.clone();
        assert!(!p.choose(21*H,true,&mut Fake("Unknown")));
        assert_eq!(p,before);
    }

    #[cfg(windows)]
    #[test]
    fn real_windows_calendar_and_utc_support_23h_and_25h_days() {
        let now=utc_ms().expect("Windows UTC");
        assert!(ClockPref::default().day(now).is_some());
        let mut zones=platform::current().unwrap();
        let zone="Pacific Standard Time";
        for (at,before,after) in [(1_773_039_600_000,20260308,20260309),(1_793_606_400_000,20261101,20261102)] {
            assert_eq!(zones.date(zone,at-1),Some(before));
            assert_eq!(zones.date(zone,at),Some(after));
        }
    }

    #[cfg(windows)]
    #[test]
    fn windows_index_hint_is_revalidated_even_when_the_requested_id_changes() {
        let now = 1_773_039_600_000;
        for zone in ["Pacific Standard Time","India Standard Time","Pacific Standard Time"] {
            let mut calendar = platform::current().unwrap();
            assert_eq!(calendar.date(zone,now - 1),
               Some(if zone=="India Standard Time" {20260309} else {20260308}));
        }
        let mut calendar = platform::current().unwrap();
        assert!(calendar.date("missing trust test zone",now).is_none());
        assert!(calendar.date("Pacific Standard Time", u64::MAX).is_none());
    }
}
