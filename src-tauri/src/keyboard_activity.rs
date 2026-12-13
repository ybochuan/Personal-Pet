//! Opt-in live keyboard and mouse visuals; do not translate text or retain input history.
use tauri::{Emitter, Manager, WebviewWindow};

fn main_visible(w: &WebviewWindow) -> bool {
    w.get_webview_window("main")
        .is_some_and(|w| w.is_visible().unwrap_or(false) && !w.is_minimized().unwrap_or(true))
}

#[cfg(windows)]
#[derive(Clone,Copy)]
enum Device { Keyboard=6, Mouse=2 }

#[cfg(windows)]
async fn set_device(window: WebviewWindow, enabled: bool, device:Device) -> bool {
    if !matches!(window.label(), "main" | "settings") { return false; }
    let caller = window.clone();
    let (tx, rx) = std::sync::mpsc::sync_channel(1);
    if window.run_on_main_thread(move || {
        let active = if !enabled {
            native::disable(device);
            false
        } else if caller.label() == "settings" && caller.is_visible().unwrap_or(false)
            && caller.is_focused().unwrap_or(false) && main_visible(&caller)
            && crate::foreground::ordinary_desktop() {
            native::start(device)
        } else {
            false
        };
        notify_flags(&caller);
        let _ = tx.send(active);
    }).is_err() { return false; }
    tauri::async_runtime::spawn_blocking(move || rx.recv().unwrap_or(false)).await.unwrap_or(false)
}

#[cfg(windows)]
fn notify_flags(w:&WebviewWindow) {
    let _=w.emit("keyboard-mouse-enabled",(native::active(),native::mouse_active()));
}

#[tauri::command]
pub async fn keyboard_activity_set(window: WebviewWindow, enabled: bool) -> bool {
    #[cfg(windows)]
    { set_device(window,enabled,Device::Keyboard).await }
    #[cfg(not(windows))]
    { let _ = (window, enabled); false }
}

#[tauri::command]
pub async fn mouse_activity_set(window: WebviewWindow, enabled: bool) -> bool {
    #[cfg(windows)]
    { set_device(window,enabled,Device::Mouse).await }
    #[cfg(not(windows))]
    { let _ = (window, enabled); false }
}

#[tauri::command]
pub fn mouse_activity_enabled(window: WebviewWindow) -> bool {
    #[cfg(windows)]
    {
        matches!(window.label(), "main" | "settings") && main_visible(&window)
            && crate::foreground::ordinary_desktop() && native::mouse_active()
    }
    #[cfg(not(windows))]
    { let _=window; false }
}

#[tauri::command]
pub fn keyboard_activity_enabled(window: WebviewWindow) -> bool {
    #[cfg(windows)]
    {
        return matches!(window.label(), "main" | "settings") && main_visible(&window)
            && crate::foreground::ordinary_desktop() && native::active();
    }
    #[cfg(not(windows))]
    { let _ = window; false }
}

#[tauri::command]
pub async fn keyboard_activity_take(window: WebviewWindow) -> u8 {
    #[cfg(windows)]
    {
        if window.label() != "main" || !native::active() { return 0; }
        if !main_visible(&window) || !crate::foreground::ordinary_desktop() {
            native::clear();
            let _ = window.run_on_main_thread(native::stop);
            return 0;
        }
        return native::take();
    }
    #[cfg(not(windows))]
    { let _ = window; 0 }
}

#[tauri::command]
pub async fn keyboard_shortcut_take(window: WebviewWindow) -> Option<&'static str> {
    #[cfg(windows)]
    {
        if window.label() != "main" || !native::active() { return None; }
        if !main_visible(&window) || !crate::foreground::ordinary_desktop() {
            native::pause();
            let _ = window.run_on_main_thread(native::stop);
            return None;
        }
        return native::take_shortcut();
    }
    #[cfg(not(windows))]
    { let _ = window; None }
}


#[tauri::command]
pub fn keyboard_privacy_set(window: WebviewWindow, enabled: bool) -> bool {
    #[cfg(windows)]
    {
        if window.label() != "settings" || !window.is_visible().unwrap_or(false)
            || !window.is_focused().unwrap_or(false) {
            return native::privacy();
        }
        native::set_privacy(enabled);
        return native::privacy();
    }
    #[cfg(not(windows))]
    { let _ = window; enabled }
}

#[tauri::command]
pub fn keyboard_visual_take(window: WebviewWindow) -> (u8, Option<&'static str>, Option<String>) {
    #[cfg(windows)]
    {
        if window.label() != "main" || !native::active() { return (0, None, None); }
        if !main_visible(&window) || !crate::foreground::ordinary_desktop() {
            native::pause();
            let _ = window.run_on_main_thread(native::stop);
            return (0, None, None);
        }
        return native::take_visual();
    }
    #[cfg(not(windows))]
    { let _ = window; (0, None, None) }
}

#[tauri::command]
pub fn mouse_visual_take(window: WebviewWindow) -> Option<(i8,i8,u8,u8,i8)> {
    #[cfg(windows)]
    {
        if window.label() != "main" || !native::mouse_active() { return None; }
        if !main_visible(&window) || !crate::foreground::ordinary_desktop() {
            native::pause();
            let _ = window.run_on_main_thread(native::stop);
            return None;
        }
        let hwnd = window.hwnd().ok()?.0;
        native::take_mouse(hwnd)
    }
    #[cfg(not(windows))]
    { let _ = window; None }
}

/// Called only from the native main thread (including tray callbacks).
pub fn stop() {
    #[cfg(windows)]
    native::stop();
}

pub fn stop_for_window(window: &WebviewWindow) {
    #[cfg(windows)]
    {
        native::pause();
        notify_flags(window);
        let _ = window.run_on_main_thread(native::stop);
    }
    #[cfg(not(windows))]
    let _ = window;
}

#[cfg(windows)]
mod native {
    use super::Device;
    use core::{mem::size_of, ptr::null_mut};
    use std::sync::atomic::{AtomicBool, AtomicI8, AtomicU8, AtomicU16, AtomicU64, AtomicUsize, Ordering::{AcqRel, Acquire, Release, Relaxed}};
    use windows_sys::Win32::{
        Foundation::{HWND, LPARAM, LRESULT, POINT, RECT, WPARAM},
        System::LibraryLoader::GetModuleHandleW,
        UI::{
            Input::{GetRawInputData, RegisterRawInputDevices, RAWINPUT, RAWINPUTDEVICE, RAWINPUTHEADER,
                RIDEV_INPUTSINK, RIDEV_REMOVE, RID_INPUT, RIM_TYPEKEYBOARD, RIM_TYPEMOUSE,
                KeyboardAndMouse::{GetAsyncKeyState, VK_CONTROL, VK_LBUTTON, VK_LWIN, VK_MENU, VK_RBUTTON, VK_RWIN, VK_SHIFT}},
            WindowsAndMessaging::{CreateWindowExW, DefWindowProcW, DestroyWindow, GetCursorPos, GetWindowRect,
                HWND_MESSAGE, RegisterClassW, RI_KEY_BREAK, SetTimer, WM_INPUT, WM_TIMER, WNDCLASSW},
        },
    };

    const CLASS: [u16; 27] = [
        76,97,110,67,111,109,112,97,110,105,111,110,75,101,121,98,111,97,114,100,83,105,110,107,86,49,0
    ];
    const MAX: u8 = 8;
    static HWND_STATE: AtomicUsize = AtomicUsize::new(0);
    static ACTIVITY: AtomicU8 = AtomicU8::new(0);
    static SHORTCUT: AtomicU8 = AtomicU8::new(0);
    static HELD: AtomicU8 = AtomicU8::new(0);
    static ENABLED: AtomicBool = AtomicBool::new(false);
    static MOUSE_ENABLED: AtomicBool = AtomicBool::new(false);
    static PRIVATE: AtomicBool = AtomicBool::new(false);
    static MOUSE_DIRTY: AtomicBool = AtomicBool::new(false);
    static MOUSE_LAST_BUTTONS: AtomicU8 = AtomicU8::new(0);
    static MOUSE_CURSOR_VALID: AtomicBool = AtomicBool::new(false);
    static MOUSE_CURSOR: AtomicU64 = AtomicU64::new(0);
    static MOUSE_PRESSED: AtomicU8 = AtomicU8::new(0);
    static MOUSE_WHEEL: AtomicI8 = AtomicI8::new(0);
    const MASKED: u16 = u16::MAX;

    fn mouse_flags(flags: u16, wheel_data: i16) -> (u8,u8,i8) {
        let down = u8::from(flags & 0x0001 != 0) | (u8::from(flags & 0x0004 != 0) << 1);
        let up = u8::from(flags & 0x0002 != 0) | (u8::from(flags & 0x0008 != 0) << 1);
        let wheel = if flags & 0x0400 != 0 { wheel_data.signum() as i8 } else { 0 };
        (down,up,wheel)
    }

    fn direction_bucket(position: i32, low: i32, high: i32) -> i8 {
        let width = (i64::from(high) - i64::from(low)).max(1);
        let delta = i64::from(position) - i64::from(low);
        ((delta.saturating_mul(16).saturating_add(width/2))/width-8).clamp(-8,8) as i8
    }

    pub(super) fn take_mouse(hwnd: HWND) -> Option<(i8,i8,u8,u8,i8)> {
        if !mouse_active() { return None; }
        let dirty = MOUSE_DIRTY.swap(false, AcqRel);
        let raw_pressed = MOUSE_PRESSED.swap(0, Relaxed);
        let wheel = MOUSE_WHEEL.swap(0, Relaxed);
        let mut cursor = POINT::default();
        let mut window = RECT::default();
        // A single replaceable native sample covers virtual/touchpad cursor
        // movement. Absolute coordinates never leave native and clear on revoke.
        if unsafe { GetCursorPos(&mut cursor) == 0 } || !mouse_active() { return None; }
        let packed = u64::from(cursor.x as u32) | (u64::from(cursor.y as u32) << 32);
        let previous = MOUSE_CURSOR.swap(packed, Relaxed);
        let moved = MOUSE_CURSOR_VALID.swap(true, Relaxed) && packed != previous;
        let held = unsafe { u8::from(GetAsyncKeyState(i32::from(VK_LBUTTON)) < 0)
            | (u8::from(GetAsyncKeyState(i32::from(VK_RBUTTON)) < 0) << 1) };
        let old = MOUSE_LAST_BUTTONS.swap(held, Relaxed);
        let pressed = raw_pressed | (held & !old);
        if !dirty && !moved && old == held && pressed == 0 && wheel == 0 { return None; }
        if unsafe { GetWindowRect(hwnd, &mut window) == 0 }
            || window.right <= window.left || window.bottom <= window.top || !mouse_active() { return None; }
        Some((direction_bucket(cursor.x, window.left, window.right),
            direction_bucket(cursor.y, window.top, window.bottom),held,pressed,wheel))
    }
    // A single replaceable keycap token, not a stream or history.
    static DISPLAY: AtomicU16 = AtomicU16::new(0);
    pub(super) fn privacy() -> bool { PRIVATE.load(Acquire) }
    pub(super) fn set_privacy(value: bool) {
        PRIVATE.store(value, Release);
        DISPLAY.store(0, Release);
        let _ = take_shortcut();
    }
    pub(super) fn take_visual() -> (u8, Option<&'static str>, Option<String>) {
        let n = take();
        let shortcut = take_shortcut();
        let key = DISPLAY.swap(0, Relaxed);
        if privacy() {
            return (n, None, (key != 0).then(|| "*".to_owned()));
        }
        let label = match shortcut {
            Some("copy") => Some("Ctrl+C".to_owned()),
            Some("paste") => Some("Ctrl+V".to_owned()),
            _ => keycap(key),
        };
        (n, shortcut, label)
    }
    fn keycap(vk: u16) -> Option<String> {
        let label = match vk {
            MASKED => "*", 0x08 => "Backspace", 0x09 => "Tab", 0x0D => "Enter",
            0x10 | 0xA0 | 0xA1 => "Shift", 0x11 | 0xA2 | 0xA3 => "Ctrl",
            0x12 | 0xA4 | 0xA5 => "Alt", 0x13 => "Pause", 0x14 => "Caps Lock",
            0x1B => "Esc", 0x20 => "Space", 0x21 => "Page Up", 0x22 => "Page Down",
            0x23 => "End", 0x24 => "Home", 0x25 => "←", 0x26 => "↑",
            0x27 => "→", 0x28 => "↓", 0x2C => "Print Screen", 0x2D => "Insert",
            0x2E => "Delete", 0x5B | 0x5C => "Win", 0x90 => "Num Lock", 0x91 => "Scroll Lock",
            0x6A => "Numpad *", 0x6B => "Numpad +", 0x6D => "Numpad -",
            0x6E => "Numpad .", 0x6F => "Numpad /",
            0xBA => ";", 0xBB => "=", 0xBC => ",", 0xBD => "-", 0xBE => ".",
            0xBF => "/", 0xC0 => "`", 0xDB => "[", 0xDC => "\\", 0xDD => "]", 0xDE => "'",
            0x30..=0x39 | 0x41..=0x5A => return char::from_u32(u32::from(vk)).map(|c| c.to_string()),
            0x60..=0x69 => return Some(format!("Numpad {}", vk - 0x60)),
            0x70..=0x87 => return Some(format!("F{}", vk - 0x6F)),
            _ => return None,
        };
        Some(label.to_owned())
    }
    pub(super) fn active() -> bool { ENABLED.load(Acquire) }
    pub(super) fn mouse_active() -> bool { MOUSE_ENABLED.load(Acquire) }
    pub(super) fn pause() { ENABLED.store(false, Release); MOUSE_ENABLED.store(false, Release); clear(); }
    pub(super) fn take() -> u8 { ACTIVITY.swap(0, Relaxed) }
    pub(super) fn take_shortcut() -> Option<&'static str> {
        match SHORTCUT.swap(0, Relaxed) { 1 => Some("copy"), 2 => Some("paste"), _ => None }
    }
    pub(super) fn clear() {
        clear_keys();
        clear_mouse();
    }
    fn clear_keys() {
        let _ = take();
        let _ = take_shortcut();
        HELD.store(0, Relaxed);
        DISPLAY.store(0, Release);
    }
    fn clear_mouse() {
        MOUSE_LAST_BUTTONS.store(0, Relaxed);
        MOUSE_CURSOR_VALID.store(false, Relaxed);
        MOUSE_CURSOR.store(0, Relaxed);
        MOUSE_PRESSED.store(0, Relaxed);
        MOUSE_WHEEL.store(0, Relaxed);
        MOUSE_DIRTY.store(false, Release);
    }

    fn increment(count: u8) -> u8 { count.saturating_add(1).min(MAX) }

    // Only one of two known keys is considered. This boolean edge tracker
    // does not retain codes or an ordered history. Matching never alters input.
    fn shortcut_id(vk: u16) -> u8 {
        match vk { 0x43 => 1, 0x56 => 2, _ => 0 }
    }
    fn matches_shortcut(assigned: u8, down: bool, repeated: bool, ctrl: bool, other: bool) -> bool {
        assigned != 0 && down && !repeated && ctrl && !other
    }

    fn keyboard_activity(lparam: LPARAM) {
        // SAFETY: RAWINPUT's buffer is zeroed and exactly bounded to its SDK size;
        // WM_INPUT's handle is borrowed only for this callback. Check device type before accessing either union. Do not retain device identifiers, typed text, or global coordinates.
        unsafe {
            let mut raw: RAWINPUT = std::mem::zeroed();
            let mut size = size_of::<RAWINPUT>() as u32;
            let header = size_of::<RAWINPUTHEADER>() as u32;
            let bytes = GetRawInputData(lparam as _, RID_INPUT, (&mut raw as *mut RAWINPUT).cast(),
                &mut size, header);
            if bytes < header || bytes > size_of::<RAWINPUT>() as u32 { return; }
            if raw.header.dwType == RIM_TYPEMOUSE {
                if !mouse_active() || bytes < header + size_of::<windows_sys::Win32::UI::Input::RAWMOUSE>() as u32 { return; }
                let mouse = raw.data.mouse;
                let buttons = mouse.Anonymous.Anonymous;
                let (down, up, wheel) = mouse_flags(buttons.usButtonFlags, buttons.usButtonData as i16);
                if down != 0 { MOUSE_PRESSED.fetch_or(down, Relaxed); }
                if wheel != 0 { MOUSE_WHEEL.store(wheel, Relaxed); }
                if mouse.lLastX != 0 || mouse.lLastY != 0 || down != 0 || up != 0 || wheel != 0 {
                    MOUSE_DIRTY.store(true, Release);
                }
                return;
            }
            if !active() || raw.header.dwType != RIM_TYPEKEYBOARD
               || bytes < header + size_of::<windows_sys::Win32::UI::Input::RAWKEYBOARD>() as u32 { return; }
            let _ = ACTIVITY.fetch_update(Relaxed, Relaxed, |n| Some(increment(n)));
            let released = (u32::from(raw.data.keyboard.Flags) & RI_KEY_BREAK) != 0;
            let vk = raw.data.keyboard.VKey;
            if !released {
                DISPLAY.store(if privacy() { MASKED } else { vk }, Relaxed);
            }
            let assigned = shortcut_id(vk);
            if assigned == 0 { return; }
            if released {
                HELD.fetch_and(!assigned, Relaxed);
                return;
            }
            let repeated = HELD.fetch_or(assigned, Relaxed) & assigned != 0;
            let down = |vk: u16| GetAsyncKeyState(i32::from(vk)) < 0;
            if matches_shortcut(assigned, true, repeated, down(VK_CONTROL),
                down(VK_SHIFT) || down(VK_MENU) || down(VK_LWIN) || down(VK_RWIN)) {
                SHORTCUT.store(assigned, Relaxed);
            }
        }
    }

    unsafe extern "system" fn window_proc(hwnd: HWND, msg: u32, wp: WPARAM, lp: LPARAM) -> LRESULT {
        if msg == WM_INPUT && (active() || mouse_active()) && HWND_STATE.load(Relaxed) == hwnd as usize {
            keyboard_activity(lp);
        } else if msg == WM_TIMER && wp == 1 && !crate::foreground::ordinary_desktop() {
            stop();
            return 0;
        }
        // SAFETY: native callback arguments belong to Windows. In particular this
        // lets Windows dispose of foreground WM_INPUT resources.
        unsafe { DefWindowProcW(hwnd, msg, wp, lp) }
    }

    fn state(device:Device) -> &'static AtomicBool {
        match device { Device::Keyboard=>&ENABLED,Device::Mouse=>&MOUSE_ENABLED }
    }
    fn clear_device(device:Device) {
        match device { Device::Keyboard=>clear_keys(),Device::Mouse=>clear_mouse() }
    }
    fn input_registration(device:Device, flags:u32, target:HWND) -> bool {
        let descriptor=RAWINPUTDEVICE {
            usUsagePage:1,usUsage:device as u16,dwFlags:flags,hwndTarget:target,
        };
        // One usage at a time: removing the mouse leaves keyboard registration intact.
        unsafe{RegisterRawInputDevices(&descriptor,1,size_of::<RAWINPUTDEVICE>() as u32)!=0}
    }

    pub(super) fn start(device:Device) -> bool {
        if state(device).load(Acquire){return true;}
        let mut window=HWND_STATE.load(Relaxed) as HWND;
        let fresh=window.is_null();
        if fresh {
            // Owner-thread lifecycle, no visible or focused window.
            unsafe {
                let module=GetModuleHandleW(null_mut());
                if module.is_null(){return false;}
                let class=WNDCLASSW{lpfnWndProc:Some(window_proc),hInstance:module,lpszClassName:CLASS.as_ptr(),..std::mem::zeroed()};
                RegisterClassW(&class);
                window=CreateWindowExW(0,CLASS.as_ptr(),CLASS.as_ptr(),0,0,0,0,0,HWND_MESSAGE,null_mut(),module,null_mut());
                if window.is_null(){return false;}
                if SetTimer(window,1,500,None)==0{DestroyWindow(window);return false;}
            }
        }
        if !input_registration(device,RIDEV_INPUTSINK,window){
            if fresh{unsafe{DestroyWindow(window);}}
            return false;
        }
        clear_device(device);
        HWND_STATE.store(window as usize,Relaxed);
        state(device).store(true,Release);
        true
    }

    pub(super) fn disable(device:Device) {
        let was=state(device).swap(false,AcqRel);
        clear_device(device);
        if was{input_registration(device,RIDEV_REMOVE,null_mut());}
        if !active()&&!mouse_active(){stop();}
    }

    pub(super) fn stop() {
        pause();
        let hwnd=HWND_STATE.swap(0,Relaxed) as HWND;
        if hwnd.is_null(){return;}
        for device in [Device::Keyboard,Device::Mouse] {
            input_registration(device,RIDEV_REMOVE,null_mut());
        }
        unsafe{DestroyWindow(hwnd);}
    }

    #[cfg(test)]
    mod tests {
        use super::*;
        #[test]
        fn raw_input_switches_keep_the_other_device_registered_and_clear_only_their_own_buffers() {
            assert!(start(Device::Keyboard));
            assert!(active()&&!mouse_active());
            ACTIVITY.store(2,Relaxed);
            assert!(start(Device::Mouse));
            assert!(active()&&mouse_active());
            MOUSE_PRESSED.store(1,Relaxed);
            disable(Device::Mouse);
            assert!(active()&&!mouse_active());
            assert_eq!(MOUSE_PRESSED.load(Relaxed),0);
            assert_eq!(ACTIVITY.load(Relaxed),2);
            assert!(start(Device::Mouse));
            MOUSE_PRESSED.store(2,Relaxed);
            disable(Device::Keyboard);
            assert!(!active()&&mouse_active());
            assert_eq!(ACTIVITY.load(Relaxed),0);
            assert_eq!(MOUSE_PRESSED.load(Relaxed),2);
            stop();
            assert!(!active()&&!mouse_active());
            assert_eq!(HWND_STATE.load(Relaxed),0);
        }
        #[test]
        fn mouse_wire_values_are_quantized_and_filter_unrelated_buttons() {
            assert_eq!(mouse_flags(0x0010 | 0x0040, 33), (0,0,0));
            assert_eq!(mouse_flags(0x0001 | 0x0008, 0), (1,2,0));
            assert_eq!(mouse_flags(0x0400, -120), (0,0,-1));
            assert_eq!(mouse_flags(0x0400, 120), (0,0,1));
            assert_eq!(direction_bucket(-1800,-1600,-1200),-8);
            assert_eq!(direction_bucket(-1400,-1600,-1200),0);
            assert_eq!(direction_bucket(10,-1600,-1200),8);
        }
        #[test]
        fn shortcuts_are_explicit_non_repeated_ctrl_only() {
            assert_eq!(shortcut_id(0x43), 1);
            assert_eq!(shortcut_id(0x56), 2);
            assert_eq!(shortcut_id(0x41), 0);
            assert!(matches_shortcut(1, true, false, true, false));
            assert!(!matches_shortcut(0, true, false, true, false));
            assert!(!matches_shortcut(1, true, false, false, false));
            assert!(!matches_shortcut(1, true, true, true, false));
            assert!(!matches_shortcut(1, false, false, true, false));
            assert!(!matches_shortcut(1, true, false, true, true));
        }
        #[test]
        fn keycap_legend_is_physical_and_bounded() {
            assert_eq!(keycap(0x41).as_deref(), Some("A"));
            assert_eq!(keycap(0x26).as_deref(), Some("↑"));
            assert_eq!(keycap(0x87).as_deref(), Some("F24"));
            assert_eq!(keycap(MASKED).as_deref(), Some("*"));
            assert!(keycap(0xE5).is_none()); // IME processing is not typed text for the pet.
        }
        #[test]
        fn anonymous_activity_counter_saturates() {
            assert_eq!(increment(0), 1);
            assert_eq!((0..99).fold(0, |n, _| increment(n)), 8);
        }
    }
}
