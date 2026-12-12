//! Opt-in live keycap display. One latest physical key only; never translate typed text.
use tauri::{Manager, WebviewWindow};

fn main_visible(w: &WebviewWindow) -> bool {
    w.get_webview_window("main")
        .is_some_and(|w| w.is_visible().unwrap_or(false) && !w.is_minimized().unwrap_or(true))
}

#[tauri::command]
pub async fn keyboard_activity_set(window: WebviewWindow, enabled: bool) -> bool {
    #[cfg(windows)]
    {
        if !matches!(window.label(), "main" | "settings") { return false; }
        let caller = window.clone();
        let (tx, rx) = std::sync::mpsc::sync_channel(1);
        if window.run_on_main_thread(move || {
            let active = if !enabled {
                native::stop();
                false
            } else if caller.label() == "settings" && caller.is_visible().unwrap_or(false)
                && caller.is_focused().unwrap_or(false) && main_visible(&caller)
                && crate::foreground::ordinary_desktop() {
                native::start()
            } else {
                false
            };
            let _ = tx.send(active);
        }).is_err() { return false; }
        return tauri::async_runtime::spawn_blocking(move || rx.recv().unwrap_or(false))
            .await.unwrap_or(false);
    }
    #[cfg(not(windows))]
    { let _ = (window, enabled); false }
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

/// Called only from the native main thread (including tray callbacks).
pub fn stop() {
    #[cfg(windows)]
    native::stop();
}

pub fn stop_for_window(window: &WebviewWindow) {
    #[cfg(windows)]
    {
        native::pause();
        let _ = window.run_on_main_thread(native::stop);
    }
    #[cfg(not(windows))]
    let _ = window;
}

#[cfg(windows)]
mod native {
    use core::{mem::size_of, ptr::null_mut};
    use std::sync::atomic::{AtomicBool, AtomicU8, AtomicU16, AtomicUsize, Ordering::{Acquire, Release, Relaxed}};
    use windows_sys::Win32::{
        Foundation::{HWND, LPARAM, LRESULT, WPARAM},
        System::LibraryLoader::GetModuleHandleW,
        UI::{
            Input::{GetRawInputData, RegisterRawInputDevices, RAWINPUT, RAWINPUTDEVICE, RAWINPUTHEADER,
                RIDEV_INPUTSINK, RIDEV_REMOVE, RID_INPUT, RIM_TYPEKEYBOARD,
                KeyboardAndMouse::{GetAsyncKeyState, VK_CONTROL, VK_LWIN, VK_MENU, VK_RWIN, VK_SHIFT}},
            WindowsAndMessaging::{CreateWindowExW, DefWindowProcW, DestroyWindow,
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
    static PRIVATE: AtomicBool = AtomicBool::new(false);
    const MASKED: u16 = u16::MAX;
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
    pub(super) fn pause() { ENABLED.store(false, Release); clear(); }
    pub(super) fn take() -> u8 { ACTIVITY.swap(0, Relaxed) }
    pub(super) fn take_shortcut() -> Option<&'static str> {
        match SHORTCUT.swap(0, Relaxed) { 1 => Some("copy"), 2 => Some("paste"), _ => None }
    }
    pub(super) fn clear() {
        let _ = take();
        let _ = take_shortcut();
        HELD.store(0, Relaxed);
        DISPLAY.store(0, Release);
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
        // WM_INPUT's handle is borrowed only for this callback. A keyboard-only
        // registration accepts no other device classes; also verify the header
        // before reading the keyboard union. Never inspect scan codes or text.
        unsafe {
            let mut raw: RAWINPUT = std::mem::zeroed();
            let mut size = size_of::<RAWINPUT>() as u32;
            let header = size_of::<RAWINPUTHEADER>() as u32;
            let bytes = GetRawInputData(lparam as _, RID_INPUT, (&mut raw as *mut RAWINPUT).cast(),
                &mut size, header);
            if bytes < header + size_of::<windows_sys::Win32::UI::Input::RAWKEYBOARD>() as u32
                || bytes > size_of::<RAWINPUT>() as u32 || raw.header.dwType != RIM_TYPEKEYBOARD {
                return;
            }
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
        if msg == WM_INPUT && active() && HWND_STATE.load(Relaxed) == hwnd as usize {
            keyboard_activity(lp);
        } else if msg == WM_TIMER && wp == 1 && !crate::foreground::ordinary_desktop() {
            stop();
            return 0;
        }
        // SAFETY: native callback arguments belong to Windows. In particular this
        // lets Windows dispose of foreground WM_INPUT resources.
        unsafe { DefWindowProcW(hwnd, msg, wp, lp) }
    }

    fn keyboard_registration(flags: u32, target: HWND) -> bool {
        let device = RAWINPUTDEVICE {
            usUsagePage: 1, usUsage: 6, dwFlags: flags, hwndTarget: target,
        };
        // SAFETY: short-lived complete keyboard-only descriptor; no mouse flags.
        unsafe { RegisterRawInputDevices(&device, 1, size_of::<RAWINPUTDEVICE>() as u32) != 0 }
    }

    pub(super) fn start() -> bool {
        if active() { return true; }
        stop();
        // SAFETY: narrow owner-thread lifecycle, immutable NUL-terminated class
        // name, and an invisible message-only window that is never focused.
        unsafe {
            let module = GetModuleHandleW(null_mut());
            if module.is_null() { return false; }
            let class = WNDCLASSW {
                lpfnWndProc: Some(window_proc), hInstance: module, lpszClassName: CLASS.as_ptr(),
                ..std::mem::zeroed()
            };
            // On a later opt-in the same process-owned class already exists.
            RegisterClassW(&class);
            let window = CreateWindowExW(0, CLASS.as_ptr(), CLASS.as_ptr(), 0, 0, 0, 0, 0,
                HWND_MESSAGE, null_mut(), module, null_mut());
            if window.is_null() { return false; }
            if SetTimer(window, 1, 500, None) == 0
                || !keyboard_registration(RIDEV_INPUTSINK, window) {
                DestroyWindow(window);
                return false;
            }
            HWND_STATE.store(window as usize, Relaxed);
            ENABLED.store(true, Release);
            true
        }
    }

    pub(super) fn stop() {
        pause();
        let hwnd = HWND_STATE.swap(0, Relaxed) as HWND;
        if hwnd.is_null() { return; }
        keyboard_registration(RIDEV_REMOVE, null_mut());
        // SAFETY: called only on the window's owner thread.
        unsafe { DestroyWindow(hwnd); }
    }

    #[cfg(test)]
    mod tests {
        use super::*;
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
