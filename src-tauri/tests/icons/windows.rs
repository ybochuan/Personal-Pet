use super::*;
use windows_sys::Win32::{
    System::Threading::{GetGuiResources, GR_GDIOBJECTS, GR_USEROBJECTS},
    UI::WindowsAndMessaging::{CreateWindowExW, DestroyWindow, LoadIconW, SendMessageW,
        HWND_MESSAGE, IDI_INFORMATION, IDI_WARNING, WM_SETICON},
};

// A message-only window owned by this test executable. No window is shown or focused.
#[test]
fn native_window_icons_are_real_bounded_pixels_without_gdi_or_user_growth() {
    unsafe {
        let class: Vec<_> = "STATIC\0".encode_utf16().collect();
        let hwnd = CreateWindowExW(0, class.as_ptr(), std::ptr::null(), 0, 0, 0, 0, 0,
            HWND_MESSAGE, null_mut(), null_mut(), std::ptr::null());
        assert!(!hwnd.is_null());
        let set = |resource| {
            let shared = LoadIconW(null_mut(), resource);
            assert!(!shared.is_null());
            SendMessageW(hwnd, WM_SETICON, ICON_BIG as usize, shared as isize);
            let rgba = window_pixels(hwnd, &|| true).expect("render test window icon");
            assert_eq!(rgba.len(), 4096);
            assert!(rgba.chunks_exact(4).any(|p| p[3] == 0));
            assert!(rgba.chunks_exact(4).any(|p| p[3] == 255));
            rgba
        };
        let info = set(IDI_INFORMATION);
        let warning = set(IDI_WARNING);
        assert_ne!(info, warning);
        let count = || [GR_GDIOBJECTS, GR_USEROBJECTS].map(|kind| GetGuiResources(GetCurrentProcess(), kind));
        let before = count();
        assert!(before[1] > 0);
        assert!(window_pixels(hwnd, &|| false).is_none());
        let first = std::cell::Cell::new(true);
        assert!(window_pixels(hwnd, &|| first.replace(false)).is_none());
        for _ in 0..64 {
            assert!(window_pixels(hwnd, &|| true).is_some_and(|rgba| rgba == warning));
        }
        let after = count();
        assert_ne!(DestroyWindow(hwnd), 0);
        assert_eq!(after, before);
    }
}

#[test]
fn limited_token_read_works_for_only_the_test_process() {
    let me = facts(unsafe { GetCurrentProcess() }).expect("read own security context");
    assert!(me.integrity > 0);
    assert_eq!(same_access(Some(me), Some(me)), !me.elevated);
}
