//! Volatile consent and two-sample recognizer. No serializable process metadata.
#[path = "window_motion.rs"]
mod window_motion;
pub use window_motion::{Observation, WindowFrame, WindowEvent, near_side, display_mode, DisplayMode};

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum AppKind {
    Edge, Chrome, Firefox, Assistant, Knowledge, Code, Notepad, NotepadPlus,
    Word, Excel, Slides, Wechat, Qq, Explorer, Other,
}

pub fn classify(path: &[u16]) -> Option<AppKind> {
    // Match only an exact ASCII basename. Do not materialize a second copy of the path.
    let name = path.rsplit(|&c| c == 92 || c == 47).next()?;
    let is = |expected: &str| name.len() == expected.len() && name.iter().zip(expected.bytes())
        .all(|(&c,b)| c < 128 && (c as u8).eq_ignore_ascii_case(&b));
    use AppKind::*;
    if is("msedge.exe") { Some(Edge) }
    else if is("chrome.exe") { Some(Chrome) }
    else if is("firefox.exe") { Some(Firefox) }
    else if is("winword.exe") { Some(Word) }
    else if is("excel.exe") { Some(Excel) }
    else if is("powerpnt.exe") { Some(Slides) }
    else if is("wechat.exe") || is("weixin.exe") { Some(Wechat) }
    else if is("qq.exe") { Some(Qq) }
    else if is("explorer.exe") { Some(Explorer) }
    else if is("codex.exe") { Some(Assistant) }
    else if is("lanrag.exe") || is("lanrag-lite.exe") { Some(Knowledge) }
    else if is("code.exe") { Some(Code) }
    else if is("notepad.exe") { Some(Notepad) }
    else if is("notepad++.exe") { Some(NotepadPlus) }
    else { None }
}

// Only a successfully inspected foreground executable counts as a switch away.
// A failed check (lock screen, full screen, lost focus) must not re-arm playback.
pub fn checked_app(path: &[u16]) -> Option<AppKind> {
    let name = path.rsplit(|&c| c == 92 || c == 47).next()?;
    if name.len() <= 4 || path.contains(&0) || !name[name.len()-4..].iter().zip(b".exe")
        .all(|(&c,b)| c < 128 && (c as u8).eq_ignore_ascii_case(b)) { return None; }
    Some(classify(name).unwrap_or(AppKind::Other))
}

#[cfg(test)]
pub fn windowed(bounds: [i32;4], monitor: [i32;4]) -> bool {
    display_mode(bounds, monitor, false, false) == Some(DisplayMode::Normal)
}

#[derive(Default)]
pub struct Gate {
    on: bool,
    sampled: Option<u64>,
    pending: Option<AppKind>,
    stable: Option<AppKind>,
    played: Option<u64>,
    motion: window_motion::Motion,
}

impl Gate {
    pub fn enabled(&self) -> bool { self.on }
    pub fn set(&mut self, enabled: bool) {
        if !enabled || !self.on {
            *self = Self { on: enabled, ..Self::default() };
        }
    }

    // A null tick can be throttled or unchanged. Cancel a queued scene only after
    // a real sample no longer confirms its source; never expose an identity to JS.
    pub fn poll_for_ui(&mut self, ms: u64, visible: bool, collect: impl FnOnce() -> Option<AppKind>)
        -> Option<&'static str> {
        let previous = self.sampled;
        let cue = self.poll(ms, visible, collect);
        if cue.is_none() && self.sampled != previous && (self.pending.is_none()
            || self.pending == Some(AppKind::Other) || self.pending != self.stable) {
            return Some("context-clear");
        }
        cue
    }

    // Reuse the same lazy, throttled sample for category and optional motion.
    pub fn poll_observation(&mut self, ms: u64, visible: bool, collect: impl FnOnce() -> Option<Observation>)
        -> Option<(Option<&'static str>, Option<WindowEvent>)> {
        let previous = self.sampled;
        let mut sample = None;
        let cue = self.poll_for_ui(ms, visible, || {
            sample = collect();
            match sample {
                Some(Observation::App(app, _)) => Some(app),
                _ => None,
            }
        });
        if self.sampled.is_none() || self.sampled == previous { return None; }
        let gap = previous.is_some_and(|t| ms.saturating_sub(t) > 7_000);
        let event = self.motion.update(sample, gap, cue.is_some_and(|id| id != "context-clear"));
        let cue = cue.or_else(|| {
            // A stable switch between two windows of the same app still has a
            // category, even when the older app-level detector emits no cue.
            if event.as_ref().is_some_and(|e| e.kind == "activate") {
                if let Some(Observation::App(app, _)) = sample { return cue_for(app); }
            }
            None
        });
        (cue.is_some() || event.is_some()).then_some((cue, event))
    }

    // Idle ambience is allowed only for the already confirmed foreground.
    // This never updates the switch detector, grants or cooldowns.
    pub fn current_cue(&self, collect: impl FnOnce() -> Option<AppKind>) -> Option<&'static str> {
        if !self.on { return None; }
        let current = self.stable?;
        if current == AppKind::Other || self.pending != self.stable || collect() != Some(current) {
            return None;
        }
        cue_for(current)
    }

    // The collector is lazy. Off, hidden and early ticks cannot call Windows.
    pub fn poll(&mut self, ms: u64, visible: bool, collect: impl FnOnce() -> Option<AppKind>)
        -> Option<&'static str> {
        if !visible { self.set(false); }
        if !self.on { return None; }
        if let Some(t) = self.sampled {
            let gap = ms.saturating_sub(t);
            if gap < 1_800 { return None; }
            if gap > 7_000 { self.pending = None; }
        }
        self.sampled = Some(ms);
        let sample = collect();
        let previous = self.pending;
        self.pending = sample;
        let app = sample?;
        if sample != previous || sample == self.stable { return None; }
        self.stable = sample;
        // A switch inside cooldown is consumed, not queued for a disruptive late replay.
        if self.played.is_some_and(|t| ms.saturating_sub(t) < 3_500) { return None; }
        let cue = cue_for(app)?;
        self.played = Some(ms);
        Some(cue)
    }
}

fn cue_for(app: AppKind) -> Option<&'static str> {
    Some(match app {
            AppKind::Edge | AppKind::Chrome | AppKind::Firefox => "site-changed",
            AppKind::Assistant => "thinking",
            AppKind::Knowledge => "search",
            AppKind::Code | AppKind::Notepad | AppKind::NotepadPlus => "typing",
            AppKind::Word => "office-word",
            AppKind::Excel => "office-excel",
            AppKind::Slides => "office-slides",
            AppKind::Wechat | AppKind::Qq => "messenger",
            AppKind::Explorer => "explorer",
            AppKind::Other => return None,
    })
}
