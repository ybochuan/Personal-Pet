#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
mod geometry;
mod local_role;
mod edge_dock_monitors;
mod context;
mod foreground_icons;
#[cfg(windows)]
mod foreground;
mod keyboard_activity;
mod window_contact;
mod window_edges;
mod trust_model;
mod trust_store;
mod trust_decision;
mod trust_service;
mod trust_clock;

type ContextGate = std::sync::Mutex<context::Gate>;
type IconGate = std::sync::Mutex<foreground_icons::Gate>;

fn apply_consent(window: &WebviewWindow, enabled: bool) -> bool {
    let state = window.state::<ContextGate>();
    let Ok(mut gate) = state.lock() else { return false; };
    gate.set(enabled);
    if !enabled {
        if let Ok(mut icons) = window.state::<IconGate>().lock() {
            icons.set(false, false);
        }
    }
    drop(gate);
    if !enabled {
        if let Some(main) = window.get_webview_window("main") {
            let main_for_ui = main.clone();
            let _ = main.run_on_main_thread(move || {
                if !window_edges::enabled(&main_for_ui) { let _ = apply_window_cover(&main_for_ui, false); }
            });
        }
        let _ = window.emit("foreground-icons-enabled", (false, false));
    }
    let _ = window.emit("app-context-enabled", enabled);
    enabled
}

// Only a visible, focused Settings window can grant consent. Both windows can revoke it.
#[tauri::command]
async fn context_set(window: WebviewWindow, enabled: bool) -> bool {
    if enabled && (!cfg!(windows) || window.label() != "settings"
        || !window.is_visible().unwrap_or(false) || !window.is_focused().unwrap_or(false)
        || !window.get_webview_window("main").is_some_and(|w| w.is_visible().unwrap_or(false))) {
        return false;
    }
    apply_consent(&window, enabled)
}

#[tauri::command]
fn context_enabled(state: tauri::State<ContextGate>) -> bool {
    state.lock().is_ok_and(|gate| gate.enabled())
}

// Only predefined cues are serializable. No renderer-supplied targets or geometry.
#[derive(serde::Serialize)]
struct ContextTick {
    cue: Option<&'static str>,
    window: Option<&'static str>,
    side: Option<&'static str>,
}

#[tauri::command]
fn context_cue(window: WebviewWindow) -> Option<ContextTick> {
    #[cfg(windows)]
    {
        if window.label() != "main" { return None; }
        let state = window.state::<ContextGate>();
        if !state.lock().ok()?.enabled() { return None; }
        let visible = window.is_visible().unwrap_or(false) && !window.is_minimized().unwrap_or(true);
        if !visible {
            apply_consent(&window, false);
            return None;
        }
        static START: std::sync::LazyLock<std::time::Instant> =
            std::sync::LazyLock::new(std::time::Instant::now);
        let pet = window.hwnd().ok().map(|h| h.0);
        let mut gate = state.lock().ok()?;
        let (cue, event) = gate.poll_observation(START.elapsed().as_millis() as u64, visible,
            || foreground::observation(pet))?;
        drop(gate);
        let mut kind = event.as_ref().map(|event| event.kind);
        if window_edges::enabled(&window) && kind != Some("activate") { kind = None; }
        match kind {
            Some("fullscreen") if !apply_window_cover(&window, true).unwrap_or(false) => kind = Some("clear"),
            Some("clear") => { let _ = apply_window_cover(&window, false); }
            _ => {}
        }
        Some(ContextTick { cue, window: kind, side: event.and_then(|event| event.side) })
    }
    #[cfg(not(windows))]
    None
}

#[tauri::command]
async fn context_current_cue(window: WebviewWindow) -> Option<&'static str> {
    #[cfg(windows)]
    {
        if window.label() != "main" || !window.is_visible().unwrap_or(false)
            || window.is_minimized().unwrap_or(true) { return None; }
        window.state::<ContextGate>().lock().ok()?.current_cue(foreground::sample)
    }
    #[cfg(not(windows))]
    None
}

// No path, PID, image or window identifier is an IPC argument. The existing
// category toggle alone is never permission to expose an app name or icon.
#[tauri::command]
fn foreground_icons_enabled(window: WebviewWindow) -> (bool, bool) {
    if !matches!(window.label(), "main" | "settings") { return (false, false); }
    window.state::<IconGate>().lock().map(|g| g.granted()).unwrap_or_default()
}

#[tauri::command]
async fn foreground_icons_set(window: WebviewWindow, wechat: bool, codex: bool) -> (bool, bool) {
    if !matches!(window.label(), "main" | "settings") { return (false, false); }
    let enable = wechat || codex;
    if enable && (!cfg!(windows) || window.label() != "settings"
        || !window.is_visible().unwrap_or(false) || !window.is_focused().unwrap_or(false)
        || !window.get_webview_window("main").is_some_and(|w|
            w.is_visible().unwrap_or(false) && !w.is_minimized().unwrap_or(true))) {
        return (false, false);
    }
    let granted = {
        let state = window.state::<ContextGate>();
        let Ok(context) = state.lock() else { return (false, false); };
        if enable && !context.enabled() { return (false, false); }
        let icons = window.state::<IconGate>();
        let Ok(mut gate) = icons.lock() else { return (false, false); };
        gate.set(wechat, codex);
        gate.granted()
    };
    let _ = window.emit("foreground-icons-enabled", granted);
    granted
}

#[tauri::command]
async fn foreground_icon(window: WebviewWindow) -> Option<foreground_icons::ForegroundIcon> {
    #[cfg(windows)]
    {
        if window.label() != "main" { return None; }
        let context = window.state::<ContextGate>();
        if !context.lock().ok()?.enabled() { return None; }
        let visible = || window.is_visible().unwrap_or(false) && !window.is_minimized().unwrap_or(true);
        if !visible() {
            apply_consent(&window, false);
            return None;
        }
        static START: std::sync::LazyLock<std::time::Instant> =
            std::sync::LazyLock::new(std::time::Instant::now);
        let state = window.state::<IconGate>();
        let (grants, icon) = {
            let mut gate = state.lock().ok()?;
            (gate.granted(), gate.poll(START.elapsed().as_millis() as u64, true)?)
        };
        if !visible() || !context.lock().ok()?.enabled()
            || state.lock().ok()?.granted() != grants { return None; }
        Some(icon)
    }
    #[cfg(not(windows))]
    None
}

use geometry::Area;
use tauri::{
    menu::{CheckMenuItem, Menu, MenuItem, PredefinedMenuItem},
    tray::TrayIconBuilder,
    Emitter, Manager, WebviewWindow, WebviewWindowBuilder, WebviewUrl, PhysicalPosition, PhysicalSize,
};

/// Only an elapsed duration, never the pressed key, pointer coordinates or active window.
#[tauri::command]
fn idle_ms() -> Option<u32> {
    #[cfg(target_os = "windows")]
    {
        use windows_sys::Win32::{
            System::SystemInformation::GetTickCount,
            UI::Input::KeyboardAndMouse::{GetLastInputInfo, LASTINPUTINFO},
        };
        let mut sample = LASTINPUTINFO {
            cbSize: std::mem::size_of::<LASTINPUTINFO>() as u32,
            dwTime: 0,
        };
        // SAFETY: sample is initialized, correctly sized and live for the call.
        let success = unsafe { GetLastInputInfo(&mut sample) };
        if success == 0 {
            return None;
        }
        // Both Windows timestamps are 32-bit ticks; handle the rollover.
        let now = unsafe { GetTickCount() };
        Some(now.wrapping_sub(sample.dwTime))
    }
    #[cfg(not(target_os = "windows"))]
    None
}

fn set_hidden(window: &WebviewWindow, hidden: bool) -> tauri::Result<()> {
    if hidden {
        keyboard_activity::stop_for_window(window);
        apply_consent(window, false);
        window_edges::pause(window);
        if let Some(panel) = window.get_webview_window("settings") { let _ = panel.close(); }
        window.hide()?;
    } else {
        window.show()?;
    }
    window.emit("companion-hidden", hidden)
}

fn area(m:&tauri::Monitor)->Area {
    let r=m.work_area();
    Area{x:r.position.x, y:r.position.y, w:r.size.width as i32, h:r.size.height as i32, dpi:m.scale_factor()}
}

fn place(w:&WebviewWindow, r:Area)->tauri::Result<()> {
    let size = PhysicalSize::new(r.w as u32, r.h as u32);
    w.set_position(PhysicalPosition::new(r.x,r.y))?;
    if w.outer_size()? != size { w.set_size(size)?; }
    Ok(())
}

#[tauri::command]
async fn compact_layout(window:WebviewWindow, scale:u32, at:Option<(i32,i32)>)->Result<(i32,i32,f64,f64),String>{
    if window.label()!="main" {return Err("Not the compact window".into())}
    let mut monitors:Vec<Area> = window.available_monitors().map_err(|e|e.to_string())?.iter().map(area).collect();
    if let Ok(Some(primary))=window.primary_monitor(){monitors.insert(0,area(&primary))}
    monitors.retain(|a|a.w>0&&a.h>0);
    if monitors.is_empty(){return Err("No work area".into())}
    let (r,virtual_y,lift)=geometry::compact_placement(&monitors,scale,at);
    place(&window,r).map_err(|e|e.to_string())?;
    Ok((r.x,virtual_y,r.dpi,lift))
}

fn settings(main:&WebviewWindow)->tauri::Result<()> {
    if let Some(panel)=main.get_webview_window("settings"){
        panel.unminimize()?;
        panel.show()?;
        return panel.set_focus();
    }
    let panel=WebviewWindowBuilder::new(main.app_handle(),"settings",WebviewUrl::App("index.html".into()))
        .title("Personal Pet · 设置与演示")
        .visible(false).decorations(false).resizable(false)
        .disable_drag_drop_handler().inner_size(830.,645.).build()?;
    if let Some(m)=main.current_monitor()? {
        let screen=area(&m);
        let pos=main.outer_position()?;
        let size=main.outer_size()?;
        let pet=Area{x:pos.x,y:pos.y,w:size.width as i32,h:size.height as i32,dpi:screen.dpi};
        place(&panel,geometry::settings_area(screen,pet))?;
    }else{panel.center()?}
    panel.show()?;
    panel.set_focus()
}

mod mouse_passthrough;
use mouse_passthrough::PassThrough;

type MousePassThroughState = std::sync::Mutex<(PassThrough, Option<CheckMenuItem<tauri::Wry>>)>;
const MOUSE_PASSTHROUGH_EVENT: &str = "mouse-passthrough-changed";

#[cfg(windows)]
fn apply_mouse_passthrough(window: &WebviewWindow, enabled: bool) -> Result<(), String> {
    use windows_sys::Win32::UI::WindowsAndMessaging::{
        GetWindowLongW, GWL_EXSTYLE, WS_EX_TRANSPARENT,
    };
    let hwnd = window.hwnd().map_err(|error| error.to_string())?;
    window.set_ignore_cursor_events(enabled).map_err(|error| error.to_string())?;
    // Check the native style because Tauri's dispatcher does not return Tao's result.
    let style = unsafe { GetWindowLongW(hwnd.0, GWL_EXSTYLE) } as u32;
    if (style & WS_EX_TRANSPARENT != 0) != enabled {
        return Err("The Windows click-through setting could not be applied".into());
    }
    Ok(())
}

#[cfg(not(windows))]
fn apply_mouse_passthrough(_window: &WebviewWindow, _enabled: bool) -> Result<(), String> {
    Err("Desktop click-through is only available on Windows".into())
}

fn apply_window_cover(main: &WebviewWindow, enabled: bool) -> Result<bool, String> {
    let state = main.state::<MousePassThroughState>();
    let mut guard = state.lock().map_err(|error| error.to_string())?;
    guard.0.cover(enabled, |ignore| apply_mouse_passthrough(main, ignore))
}

fn rescue_window_cover(main: &WebviewWindow) -> Result<(), String> {
    let state = main.state::<MousePassThroughState>();
    let mut guard = state.lock().map_err(|error| error.to_string())?;
    guard.0.rescue(|ignore| apply_mouse_passthrough(main, ignore))
}

fn set_mouse_passthrough(main: &WebviewWindow, enabled: bool) -> Result<bool, String> {
    let shared = main.state::<MousePassThroughState>();
    let (changed, menu, actual) = {
        let mut guard = shared.lock().map_err(|error| error.to_string())?;
        let (state, menu) = &mut *guard;
        let changed = state.set(enabled, |ignore| apply_mouse_passthrough(main, ignore));
        (changed, menu.clone(), state.enabled)
    };
    // A native check item toggles itself on click, even if application fails.
    if let Some(menu) = menu {
        let _ = menu.set_checked(actual);
    }
    if changed? {
        let _ = main.emit_to("main", MOUSE_PASSTHROUGH_EVENT, actual);
    }
    Ok(actual)
}

#[tauri::command]
fn mouse_passthrough_get(window: WebviewWindow) -> Result<bool, String> {
    if !matches!(window.label(), "main" | "settings") {
        return Err("Unsupported mouse click-through caller".into());
    }
    window.state::<MousePassThroughState>().lock()
        .map(|state| state.0.enabled)
        .map_err(|error| error.to_string())
}

#[tauri::command]
fn mouse_passthrough_set(window: WebviewWindow, enabled: bool) -> Result<bool, String> {
    if !matches!(window.label(), "main" | "settings") {
        return Err("Unsupported mouse click-through caller".into());
    }
    let main = window.get_webview_window("main").ok_or("Desktop pet window unavailable")?;
    set_mouse_passthrough(&main, enabled)
}

#[tauri::command]
async fn window_control(window: WebviewWindow, action: String) -> Result<(), String> {
    let result = match (window.label(),action.as_str()) {
        ("main","hide") => set_hidden(&window,true),
        ("main","open") => settings(&window),
        ("settings","close") => window.close(),
        ("settings","drag") => window.start_dragging(),
        _ => return Err("Unsupported window action".into()),
    };
    result.map_err(|e| e.to_string())
}

fn main() {
    tauri::Builder::default()
        .manage(ContextGate::default())
        .manage(IconGate::default())
        .manage(window_edges::EdgeState::default())
        .manage(trust_service::TrustService::default())
        .manage(MousePassThroughState::default())
        .invoke_handler(tauri::generate_handler![idle_ms, window_control, compact_layout, edge_dock_monitors::edge_dock_monitors, context_set, context_enabled, context_cue, context_current_cue,
            foreground_icons_set, foreground_icons_enabled, foreground_icon,
            window_edges::window_edges_set, window_edges::window_edges_enabled, window_edges::window_edges_take, window_edges::window_edges_suspend,
            local_role::local_role_manifest, local_role::local_role_sheet,
        trust_service::trust_exchange,
            mouse_passthrough_get, mouse_passthrough_set,
            keyboard_activity::keyboard_activity_set, keyboard_activity::keyboard_activity_take,
            keyboard_activity::keyboard_activity_enabled, keyboard_activity::keyboard_shortcut_take,
            keyboard_activity::keyboard_privacy_set, keyboard_activity::keyboard_visual_take, keyboard_activity::mouse_visual_take,
            keyboard_activity::mouse_activity_set, keyboard_activity::mouse_activity_enabled])
        .setup(|app| {
            if let Some(main)=app.get_webview_window("main") { window_edges::initialize(&main); }
            let show = MenuItem::with_id(app, "show", "显示桌宠", true, None::<&str>)?;
            let hide = MenuItem::with_id(app, "hide", "隐藏桌宠", true, None::<&str>)?;
            let exit = MenuItem::with_id(app, "exit", "退出 Personal Pet", true, None::<&str>)?;
            let settings_entry = MenuItem::with_id(app, "settings", "打开设置", true, None::<&str>)?;
            let click_through = CheckMenuItem::with_id(
                app, "mouse-passthrough", "鼠标穿透", cfg!(windows), false, None::<&str>,
            )?;
            let restore = MenuItem::with_id(app, "restore-interaction", "显示并恢复互动", true, None::<&str>)?;
            let before_interaction = PredefinedMenuItem::separator(app)?;
            let before_exit = PredefinedMenuItem::separator(app)?;
            let menu = Menu::with_items(
                app,
                &[
                    &settings_entry, &show, &hide,
                    &before_interaction, &restore, &click_through,
                    &before_exit, &exit,
                ],
            )?;
            let icon = app.default_window_icon().expect("bundled icon").clone();
            TrayIconBuilder::new()
                .tooltip("Personal Pet")
                .icon(icon)
                .menu(&menu)
                .on_menu_event(|app, event| {
                    if event.id.as_ref() == "exit" {
                        keyboard_activity::stop();
                        let handle=app.clone();
                        tauri::async_runtime::spawn(async move{
                            if !trust_service::shutdown(&handle).await { return; }
                            handle.exit(0);
                        });
                        return;
                    }
                    if let Some(window) = app.get_webview_window("main") {
                        match event.id.as_ref() {
                            "show" => { let _ = set_hidden(&window, false); }
                            "hide" => { let _ = set_hidden(&window, true); }
                            "settings" => { let _ = settings(&window); }
                            "mouse-passthrough" => {
                                if let Ok(enabled) = mouse_passthrough_get(window.clone()) {
                                    let _ = set_mouse_passthrough(&window, !enabled);
                                }
                            }
                            "restore-interaction" => {
                                let _ = rescue_window_cover(&window);
                                let _ = set_mouse_passthrough(&window, false);
                                let _ = set_hidden(&window, false);
                                let _ = window.emit_to("main", "companion-restore-interaction", ());
                            }
                            _ => {}
                        }
                    }
                })
                .build(app)?;
            let shared = app.state::<MousePassThroughState>();
            let mut guard = shared.lock().expect("click-through state");
            guard.0.tray_ready = true;
            guard.1 = Some(click_through);
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("could not start Personal Pet");
}
