//! Local window-interaction preference and strictly semantic, rate-limited edge bridge.
use tauri::{Emitter, Manager, WebviewWindow};
use std::sync::Mutex;
use crate::window_contact::{ContactFrame, ContactTracker, TopRest, ContactEvent};

#[derive(Default)]
pub struct Gate {
    enabled: bool,
    epoch: u64,
    last_ms: Option<u64>,
    hot: bool,
    covered: bool,
    tracker: ContactTracker,
    top: TopRest,
    attention: Option<(u64, &'static str)>,
    last_notice: Option<u64>,
}
pub type EdgeState = Mutex<Gate>;

#[derive(serde::Serialize)]
struct Contact { u: f64, v: f64 }

#[derive(serde::Serialize)]
struct Cue {
    kind: &'static str,
    side: Option<&'static str>,
    contact: Option<Contact>,
    strength: &'static str,
}

#[derive(serde::Serialize)]
pub struct Tick {
    epoch: u64,
    hot: bool,
    event: Option<Cue>,
}

fn signal(kind: &'static str) -> Cue {
    Cue { kind, side: None, contact: None, strength: "soft" }
}

pub(crate) fn enabled(window: &WebviewWindow) -> bool {
    window.state::<EdgeState>().lock().is_ok_and(|g| g.enabled)
}

fn preference_path(window:&WebviewWindow)->Option<std::path::PathBuf>{
    Some(window.path().app_config_dir().ok()?.join("window-interaction"))
}

pub(crate) fn initialize(window:&WebviewWindow){
    if !cfg!(windows) {return;}
    let saved=preference_path(window).and_then(|p|std::fs::read(p).ok());
    let enabled=saved.as_deref()!=Some(b"off");
    set(window,enabled);
}

fn set(window: &WebviewWindow, enabled: bool) -> bool {
    let shared = window.state::<EdgeState>();
    let Ok(mut state) = shared.lock() else { return false };
    if state.enabled != enabled {
        let epoch = state.epoch.wrapping_add(1);
        *state = Gate { enabled, epoch, ..Gate::default() };
    }
    drop(state);
    if !enabled {
        if let Some(main) = window.get_webview_window("main") {
            let target = main.clone();
            let _ = main.run_on_main_thread(move || {
                if !crate::window_edges::enabled(&target) {
                    let _ = crate::apply_window_cover(&target, false);
                }
            });
        }
    }
    let _ = window.emit("window-edges-enabled", enabled);
    enabled
}

pub(crate) fn pause(window: &WebviewWindow) {
    let shared=window.state::<EdgeState>();
    if let Ok(mut state)=shared.lock(){
        *state=Gate{enabled:state.enabled,epoch:state.epoch.wrapping_add(1),..Gate::default()};
    }
    let _=crate::apply_window_cover(window,false);
}

#[tauri::command]
pub fn window_edges_suspend(window:WebviewWindow) {
    if window.label()=="main" && enabled(&window) {
        pause(&window);
    }
}

#[tauri::command]
pub fn window_edges_enabled(window: WebviewWindow) -> bool {
    matches!(window.label(), "main" | "settings") && enabled(&window)
}

#[tauri::command]
pub async fn window_edges_set(window: WebviewWindow, on: bool) -> bool {
    if !cfg!(windows) || window.label() != "settings" { return false; }
    if on && (!window.is_visible().unwrap_or(false) || !window.is_focused().unwrap_or(false)
        || !window.get_webview_window("main").is_some_and(|w|
            w.is_visible().unwrap_or(false) && !w.is_minimized().unwrap_or(true))) {
        return false;
    }
    if let Some(path)=preference_path(&window) {
        if let Some(parent)=path.parent() { let _=std::fs::create_dir_all(parent); }
        let _=std::fs::write(path,if on {&b"on"[..]} else {&b"off"[..]});
    }
    set(&window, on)
}

fn local_canvas([l,t,r,b]: [f64;4], (x,y,w,h): (i32,i32,u32,u32)) -> Option<([i32;4],[i32;4])> {
    if [l,t,r,b].iter().any(|v| !v.is_finite() || *v < 0.0 || *v > 1.0)
        || r-l < 0.07 || b-t < 0.1 || w == 0 || h == 0 || w > 12000 || h > 12000 { return None; }
    let px = |z: f64| x.saturating_add((z*f64::from(w)).round() as i32);
    let py = |z: f64| y.saturating_add((z*f64::from(h)).round() as i32);
    let canvas = [px(l),py(t),px(r),py(b)];
    let bx = |z: f64| px(l+(r-l)*z/360.0);
    let by = |z: f64| py(t+(b-t)*z/320.0);
    let body = [bx(138.0),by(104.0),bx(230.0),by(250.0)];
    (body[0] < body[2] && body[1] < body[3]).then_some((canvas,body))
}

#[tauri::command]
pub fn window_edges_take(window: WebviewWindow, canvas: [f64;4]) -> Option<Tick> {
    #[cfg(windows)]
    {
        use crate::context::DisplayMode;
        if window.label() != "main" || !enabled(&window) { return None; }
        if !window.is_visible().unwrap_or(false) || window.is_minimized().unwrap_or(true) {
            pause(&window);
            return None;
        }
        static START: std::sync::LazyLock<std::time::Instant> =
            std::sync::LazyLock::new(std::time::Instant::now);
        let now = START.elapsed().as_millis() as u64;
        let shared = window.state::<EdgeState>();
        let mut state = shared.lock().ok()?;
        if !state.enabled { return None; }
        let limit = if state.hot { 65 } else { 200 };
        if state.last_ms.is_some_and(|t| now.saturating_sub(t) < limit) {
            return Some(Tick { epoch: state.epoch, hot: state.hot, event: None });
        }
        state.last_ms = Some(now);
        let pet = window.hwnd().ok().map(|h| h.0);
        let sample = crate::foreground::sample_contact(pet);
        let full = sample.is_some_and(|f| f.mode == DisplayMode::Fullscreen);
        let had_cover = state.covered;
        let event = if full || had_cover {
            let _ = state.tracker.update(now,None);
            state.top=TopRest::default();
            state.attention=None;
            state.hot = false;
            state.covered = full;
            if full { Some(signal("fullscreen")) } else { Some(signal("clear")) }
        } else {
            let convert=|f:crate::foreground::ContactFrame| {
                let [x,y,r,b]=f.pet_rect;
                let (width,height)=(u32::try_from(i64::from(r)-i64::from(x)).ok()?,
                                    u32::try_from(i64::from(b)-i64::from(y)).ok()?);
                let (canvas,body) = local_canvas(canvas,(x,y,width,height))?;
                Some(ContactFrame { key:f.key,bounds:f.bounds,work:f.work,body,canvas,
                    scale:f.dpi_scale,precise:f.precise,maximized:f.mode==DisplayMode::Maximized })
            };
            let measured=sample.or_else(||crate::foreground::sample_top_behind_pet(pet,|frame|{
                convert(frame).map_or((false,false),|f|(f.top_support().is_some(),f.obstructs_top()))
            })).and_then(convert);
            let top=state.top.update(now,measured);
            let side=state.tracker.update(now,measured);
            let attention=measured.and_then(|f|f.attention_side().map(|side|(f.key,side)));
            let noticed=attention.is_some() && attention!=state.attention
                && state.last_notice.is_none_or(|t|now.saturating_sub(t)>=900);
            state.attention=attention;
            let event=top.or(side).or_else(||{
                if !noticed || state.top.is_candidate(){return None;}
                state.last_notice=Some(now);
                Some(ContactEvent{kind:"notice",side:attention.map(|(_,s)|s),contact:None,strength:"soft"})
            });
            state.hot = state.tracker.nearby() || state.top.is_candidate() || attention.is_some();
            event.map(|e| Cue {kind:e.kind,side:e.side,strength:e.strength,
                contact:e.contact.map(|c| Contact{u:c.u,v:c.v})})
        };
        let mut result = Tick { epoch:state.epoch, hot:state.hot, event };
        drop(state);
        if full {
            if !crate::apply_window_cover(&window,true).unwrap_or(false) {
                result.event = Some(signal("clear"));
            }
        } else if had_cover {
            let _ = crate::apply_window_cover(&window,false);
        }
        Some(result)
    }
    #[cfg(not(windows))]
    { let _ = (window,canvas); None }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn canvas_is_strictly_local_and_preserves_negative_desktop_coordinates() {
        let (art,body)=local_canvas([0.1,0.4,0.9,0.95],(-280,60,260,240)).unwrap();
        assert_eq!(art,[-254,156,-46,288]);
        assert!(body[0]>=art[0]&&body[2]<=art[2]&&body[1]>=art[1]&&body[3]<=art[3]);
        assert!(local_canvas([0.0,0.0,2.0,1.0],(0,0,300,300)).is_none());
        assert!(local_canvas([0.0,f64::NAN,1.0,1.0],(0,0,300,300)).is_none());
    }
}
