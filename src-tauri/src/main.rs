#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
mod geometry;
mod context;
mod foreground_icons;
#[cfg(windows)]
mod foreground;
mod keyboard_activity;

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
    if !enabled { let _ = window.emit("foreground-icons-enabled", (false, false)); }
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

// JS can request one tick, never a process or a window. Return only a predefined animation.
#[tauri::command]
async fn context_cue(window: WebviewWindow) -> Option<&'static str> {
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
        let mut gate = state.lock().ok()?;
        gate.poll_for_ui(START.elapsed().as_millis() as u64, visible, foreground::sample)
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
    menu::{Menu, MenuItem},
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
async fn compact_layout(window:WebviewWindow, scale:u32, at:Option<(i32,i32)>)->Result<(i32,i32,f64),String>{
    if window.label()!="main" {return Err("Not the compact window".into())}
    let mut monitors:Vec<Area> = window.available_monitors().map_err(|e|e.to_string())?.iter().map(area).collect();
    if let Ok(Some(primary))=window.primary_monitor(){monitors.insert(0,area(&primary))}
    monitors.retain(|a|a.w>0&&a.h>0);
    if monitors.is_empty(){return Err("No work area".into())}
    let r=geometry::layout(&monitors,scale,at);
    place(&window,r).map_err(|e|e.to_string())?;
    Ok((r.x,r.y,r.dpi))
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
        .invoke_handler(tauri::generate_handler![idle_ms, window_control, compact_layout, context_set, context_enabled, context_cue, context_current_cue,
            foreground_icons_set, foreground_icons_enabled, foreground_icon,
            keyboard_activity::keyboard_activity_set, keyboard_activity::keyboard_activity_take,
            keyboard_activity::keyboard_activity_enabled, keyboard_activity::keyboard_shortcut_take,
            keyboard_activity::keyboard_privacy_set, keyboard_activity::keyboard_visual_take])
        .setup(|app| {
            let show = MenuItem::with_id(app, "show", "显示 Personal Pet", true, None::<&str>)?;
            let hide = MenuItem::with_id(app, "hide", "隐藏", true, None::<&str>)?;
            let exit = MenuItem::with_id(app, "exit", "退出 Personal Pet", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&show, &hide, &exit])?;
            let icon = app.default_window_icon().expect("bundled icon").clone();
            TrayIconBuilder::new()
                .tooltip("Personal Pet")
                .icon(icon)
                .menu(&menu)
                .on_menu_event(|app, event| {
                    if event.id.as_ref() == "exit" {
                        keyboard_activity::stop();
                        app.exit(0);
                        return;
                    }
                    if let Some(window) = app.get_webview_window("main") {
                        match event.id.as_ref() {
                            "show" => { let _ = set_hidden(&window, false); }
                            "hide" => { let _ = set_hidden(&window, true); }
                            _ => {}
                        }
                    }
                })
                .build(app)?;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("could not start Personal Pet");
}
