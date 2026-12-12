//! Optional icon lane. Independent, per-app session grants; no renderer-provided targets.
#[cfg(windows)]
#[path = "icon_win32.rs"]
mod win32;

const EDGE: usize = 32;
const BYTES: usize = EDGE * EDGE * 4;

#[derive(serde::Serialize)]
pub struct ForegroundIcon {
    pub app: &'static str,
    pub width: u8,
    pub height: u8,
    pub rgba: Option<Vec<u8>>,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum App {
    Codex,
    Wechat,
    Other,
}

#[derive(Default, Clone, Copy, PartialEq, Eq)]
struct Grants {
    wechat: bool,
    codex: bool,
}

impl Grants {
    fn identify(self, path: &[u16]) -> Option<App> {
        // Match the foreground process only. Never open this path or return it to the UI.
        if path.len() < 4 || path[0] > 127 || !(path[0] as u8).is_ascii_alphabetic()
            || path[1..3] != [58, 92] || path[3..].iter().any(|&c| matches!(c, 0 | 47 | 58))
        {
            return None;
        }
        let name = path.rsplit(|&c| c == 92).next()?;
        let is = |s: &str| name.len() == s.len() && name.iter().zip(s.bytes())
            .all(|(&c,b)| c < 128 && (c as u8).eq_ignore_ascii_case(&b));
        if self.codex && is("codex.exe") {
            Some(App::Codex)
        } else if self.wechat && (is("wechat.exe") || is("weixin.exe")) {
            Some(App::Wechat)
        } else {
            None
        }
    }
}

#[derive(Default)]
pub struct Gate {
    grants: Grants,
    sampled: Option<u64>,
    pending: Option<App>,
    stable: Option<App>,
    played: Option<u64>,
}

impl Gate {
    pub fn set(&mut self, wechat: bool, codex: bool) {
        let grants = Grants { wechat, codex };
        if grants != self.grants {
            *self = Self { grants, ..Self::default() };
        }
    }

    pub fn granted(&self) -> (bool, bool) {
        (self.grants.wechat, self.grants.codex)
    }

    #[cfg(windows)]
    pub fn poll(&mut self, ms: u64, visible: bool) -> Option<ForegroundIcon> {
        self.tick(ms, visible, win32::collect)
    }

    fn tick(&mut self, ms: u64, visible: bool,
        collect: impl FnOnce(Grants, Option<App>) -> Option<(App, Option<Vec<u8>>)>)
        -> Option<ForegroundIcon> {
        if !visible { self.set(false, false); }
        if self.granted() == (false, false) { return None; }
        if let Some(last) = self.sampled {
            let gap = ms.saturating_sub(last);
            if gap < 1_800 { return None; }
            if gap > 7_000 { self.pending = None; }
        }
        self.sampled = Some(ms);
        let cooled = self.played.is_none_or(|t| ms.saturating_sub(t) >= 30_000);
        let wanted = self.pending.filter(|&app| cooled && app != App::Other && Some(app) != self.stable);
        let Some((app, rgba)) = collect(self.grants, wanted) else {
            // An unsafe or missing sample breaks the pair but never counts as switching away.
            self.pending = None;
            return None;
        };
        let id = Some(app);
        // Consume suppressed transitions, including two verified, unlisted samples.
        if id == self.pending { self.stable = id; }
        self.pending = id;
        if Some(app) != wanted { return None; }
        let app = match app { App::Codex => "codex", App::Wechat => "wechat", App::Other => return None };
        self.played = Some(ms);
        Some(ForegroundIcon {
            app,
            width: EDGE as u8, height: EDGE as u8,
            rgba: rgba.filter(|pixels| pixels.len() == BYTES),
        })
    }
}

#[derive(Clone, Copy, PartialEq, Eq)]
struct Access {
    session: u32,
    logon: (i32, u32),
    integrity: u32,
    elevated: bool,
}

fn same_access(ours: Option<Access>, theirs: Option<Access>) -> bool {
    matches!((ours, theirs), (Some(a), Some(b)) if !a.elevated && a == b)
}

// DrawIconEx handles both alpha icons and older AND/XOR masks. Composite over black and
// white, then recover straight-alpha RGBA, never trusting unused GDI high bytes.
fn unmatte(black: &[u8; BYTES], white: &[u8; BYTES]) -> Option<Vec<u8>> {
    let mut pixels = Vec::with_capacity(BYTES);
    let mut visible = false;
    for (b, w) in black.chunks_exact(4).zip(white.chunks_exact(4)) {
        let delta: u32 = (0..3).map(|i| w[i].saturating_sub(b[i]) as u32).sum();
        let alpha = 255 - (delta + 1) / 3;
        if alpha == 0 {
            pixels.extend_from_slice(&[0; 4]);
        } else {
            visible = true;
            let straight = |c: u8| ((c as u32 * 255 + alpha / 2) / alpha).min(255) as u8;
            pixels.extend_from_slice(&[straight(b[2]), straight(b[1]), straight(b[0]), alpha as u8]);
        }
    }
    visible.then_some(pixels)
}

#[cfg(test)]
#[path = "../tests/icons/policy.rs"]
mod tests;
