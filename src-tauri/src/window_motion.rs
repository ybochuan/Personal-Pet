//! One volatile comparison pair within the existing foreground consent gate.
//! Only WindowEvent's fixed vocabulary crosses the UI boundary, never frames.
use super::AppKind;

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum DisplayMode { Normal, Maximized, Fullscreen }

pub fn display_mode([l,t,r,b]: [i32;4], [x,y,u,v]: [i32;4], zoomed: bool, full_client: bool)
    -> Option<DisplayMode> {
    if l >= r || t >= b || x >= u || y >= v || l >= u || t >= v || r <= x || b <= y {
        return None;
    }
    // A maximized window can overhang every desktop edge when the taskbar hides.
    // Only its client area, not its invisible resize borders, can prove fullscreen.
    if l <= x && t <= y && r >= u && b >= v && (!zoomed || full_client) {
        return Some(DisplayMode::Fullscreen);
    }
    Some(if zoomed { DisplayMode::Maximized } else { DisplayMode::Normal })
}

// Inputs are physical pixels, verified on the same monitor by the adapter.
// Relative margins adapt to pet size and DPI. Widen before any arithmetic.
pub fn near_side(app: [i32;4], pet: [i32;4]) -> Option<&'static str> {
    let [l,t,r,b] = app.map(i64::from);
    let [x,y,u,v] = pet.map(i64::from);
    if l >= r || t >= b || x >= u || y >= v { return None; }
    let pad = ((u-x).min(v-y) / 4).clamp(12, 120);
    if l > u+pad || r < x-pad || t > v+pad || b < y-pad { return None; }
    Some(if l+r < x+u { "left" } else { "right" })
}

#[derive(Clone, Copy)]
pub struct WindowFrame {
    // Per-run opaque equality key. Never a handle, file name, or PID.
    pub key: u64,
    pub bounds: [i32;4],
    pub maximized: bool,
    pub side: Option<&'static str>,
}

impl WindowFrame {
    fn settled_with(self, next: Self) -> bool {
        self.key == next.key && self.maximized == next.maximized &&
            self.bounds.iter().zip(next.bounds).all(|(a,b)| a.abs_diff(b) <= 4)
    }

    fn size(self) -> (i64,i64) {
        let [l,t,r,b] = self.bounds.map(i64::from);
        (r-l,b-t)
    }
}

#[derive(Clone, Copy)]
pub enum Observation {
    App(AppKind, Option<WindowFrame>),
    Fullscreen,
}

#[derive(Debug, PartialEq, Eq)]
pub struct WindowEvent {
    pub kind: &'static str,
    pub side: Option<&'static str>,
}

#[derive(Default)]
pub(super) struct Motion {
    pending: Option<WindowFrame>,
    settled: Option<WindowFrame>,
    fullscreen: bool,
}

impl Motion {
    pub(super) fn update(&mut self, sample: Option<Observation>, gap: bool, activation: bool)
        -> Option<WindowEvent> {
        let leaving_fullscreen = self.fullscreen;
        self.fullscreen = matches!(sample, Some(Observation::Fullscreen));
        let frame = match sample {
            Some(Observation::App(app, frame)) if app != AppKind::Other => frame,
            _ => None,
        };
        if gap || frame.is_none() {
            self.pending = None;
            self.settled = None;
        }
        let previous = std::mem::replace(&mut self.pending, frame);
        if self.fullscreen || leaving_fullscreen {
            // Reassert quiet on each valid tick, even if the renderer missed the first.
            let kind = if self.fullscreen { "fullscreen" } else { "clear" };
            return Some(WindowEvent { kind, side:None });
        }
        let frame = frame?;
        let previous = previous?;
        if previous.key != frame.key { return None; }
        let side = frame.side;
        let Some(old) = self.settled.filter(|old| old.key == frame.key) else {
            // Only a confirmed category switch or a real same-app window change.
            // Reacquiring after a failed sample alone does not trigger playback.
            let switched = activation || self.settled.is_some();
            self.settled = Some(frame);
            return switched.then_some(WindowEvent { kind:"activate", side });
        };
        if !previous.settled_with(frame) || old.settled_with(frame) { return None; }
        self.settled = Some(frame); // Consume distant changes too; never replay on pet movement.
        side?;
        let (w,h) = old.size();
        let (nw,nh) = frame.size();
        let kind = if old.maximized != frame.maximized {
            if frame.maximized { "maximize" } else { "restore" }
        } else if w.abs_diff(nw) > 4 || h.abs_diff(nh) > 4 {
            "resize"
        } else {
            "move"
        };
        Some(WindowEvent { kind, side })
    }
}
