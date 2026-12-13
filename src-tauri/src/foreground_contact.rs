//! A single native contact sample, with no IPC or retained handles.
use super::{bounds, display_mode, DisplayMode, Snapshot};
use std::{collections::hash_map::RandomState, hash::BuildHasher, mem::size_of, sync::LazyLock};
use windows_sys::Win32::{
    Foundation::{HWND, RECT},
    Graphics::{
        Dwm::{DwmGetWindowAttribute, DWMWA_CLOAKED, DWMWA_EXTENDED_FRAME_BOUNDS},
        Gdi::{MonitorFromWindow, MONITOR_DEFAULTTONULL},
    },
    System::Threading::GetCurrentProcessId,
    UI::{
        HiDpi::{GetAwarenessFromDpiAwarenessContext, GetDpiForWindow, GetThreadDpiAwarenessContext,
            GetWindowDpiAwarenessContext, DPI_AWARENESS_PER_MONITOR_AWARE},
        WindowsAndMessaging::{GetAncestor, GetClassNameW, GetWindow,
            GetWindowInfo, GetWindowThreadProcessId, GA_ROOT, GW_OWNER, WINDOWINFO, WS_CAPTION,
            WS_CHILD, WS_EX_NOACTIVATE, WS_EX_TOOLWINDOW, WS_EX_TRANSPARENT, WS_MINIMIZE,
            WS_POPUP, WS_THICKFRAME, WS_VISIBLE},
    },
};

/// Signed, half-open physical screen rects. Only mode is useful in fullscreen.
#[derive(Clone, Copy)]
pub struct ContactFrame {
    pub key: u64,
    pub bounds: [i32; 4],
    pub work: [i32; 4],
    pub pet_rect: [i32; 4],
    pub dpi_scale: f64,
    pub mode: DisplayMode,
    pub precise: bool,
}

fn eligible(style: u32, extended: u32, class: &[u16], mode: DisplayMode) -> bool {
    if style & (WS_VISIBLE | WS_CHILD | WS_MINIMIZE) != WS_VISIBLE
        || extended & (WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE | WS_EX_TRANSPARENT) != 0
        || (mode != DisplayMode::Fullscreen && style & WS_POPUP != 0
            && style & (WS_CAPTION | WS_THICKFRAME) == 0) {
        return false;
    }
    // Only a window class, never a title. Do not exclude Explorer by process:
    // ordinary File Explorer windows may use the same process as the taskbar.
    !class.is_empty() && !["Shell_TrayWnd", "Shell_SecondaryTrayWnd", "Progman", "WorkerW",
        "#32768", "#32769", "#32770", "tooltips_class32", "MultitaskingViewFrame",
        "Windows.UI.Core.CoreWindow", "TaskListThumbnailWnd"]
        .iter().any(|name| class.iter().copied().eq(name.encode_utf16()))
}

impl Snapshot {
    pub(super) fn contact(&self, pet: HWND, still_current: impl FnOnce()->bool) -> Option<ContactFrame> {
        let hwnd = self.hwnd;
        let mut pid = 0;
        let mut front = WINDOWINFO { cbSize: size_of::<WINDOWINFO>() as u32, ..Default::default() };
        let mut own = front;
        let mut class = [0u16; 256];
        let mut cloaked = 0u32;
        let mut rect = RECT::default();
        // SAFETY: all handles are borrowed; output buffers are stack-local and
        // sized for their Win32 attributes. No process handles or DPI changes.
        unsafe {
            if MonitorFromWindow(pet, MONITOR_DEFAULTTONULL) != self.monitor
                || GetWindowThreadProcessId(pet, &mut pid) == 0 || pid != GetCurrentProcessId()
                || GetAncestor(hwnd, GA_ROOT) != hwnd || !GetWindow(hwnd, GW_OWNER).is_null()
                || GetWindowInfo(hwnd, &mut front) == 0 || GetWindowInfo(pet, &mut own) == 0
                || own.dwStyle & (WS_VISIBLE | WS_MINIMIZE) != WS_VISIBLE
                || GetAwarenessFromDpiAwarenessContext(GetThreadDpiAwarenessContext()) != DPI_AWARENESS_PER_MONITOR_AWARE
                || GetAwarenessFromDpiAwarenessContext(GetWindowDpiAwarenessContext(pet)) != DPI_AWARENESS_PER_MONITOR_AWARE
                || DwmGetWindowAttribute(hwnd, DWMWA_CLOAKED as u32,
                    (&raw mut cloaked).cast(), size_of::<u32>() as u32) != 0 || cloaked != 0 {
                return None;
            }
            let measured = DwmGetWindowAttribute(hwnd, DWMWA_EXTENDED_FRAME_BOUNDS as u32,
                (&raw mut rect).cast(), size_of::<RECT>() as u32) == 0;
            let frame = self.frame(measured.then(|| bounds(rect)), bounds(own.rcClient), GetDpiForWindow(pet))?;
            let n = GetClassNameW(hwnd, class.as_mut_ptr(), class.len() as i32);
            (eligible(front.dwStyle, front.dwExStyle, class.get(..n as usize)?, frame.mode)
                && still_current()
                && GetWindowThreadProcessId(hwnd, &mut pid) != 0 && pid == self.pid
                && MonitorFromWindow(hwnd, MONITOR_DEFAULTTONULL) == self.monitor
                && MonitorFromWindow(pet, MONITOR_DEFAULTTONULL) == self.monitor).then_some(frame)
        }
    }

    fn frame(&self, visible: Option<[i32;4]>, pet_rect: [i32;4], dpi: u32) -> Option<ContactFrame> {
        let [x, y, u, v] = self.display;
        let [l, t, r, b] = self.work;
        if dpi == 0 || l >= r || t >= b || l < x || t < y || r > u || b > v {
            return None;
        }
        display_mode(pet_rect, self.display, false, false)?;
        // Never invent a contact point from invisible resize borders.
        let (bounds, mode) = match visible {
            Some(rect) => (rect, display_mode(rect, self.display, self.zoomed, self.full_client)?),
            None if self.mode == DisplayMode::Fullscreen => (self.rect, self.mode),
            None => return None,
        };
        static SALT: LazyLock<RandomState> = LazyLock::new(RandomState::new);
        Some(ContactFrame {
            key: SALT.hash_one((self.hwnd as usize, self.pid, self.monitor as usize, self.display, self.work, dpi)),
            bounds, work: self.work, pet_rect, dpi_scale: dpi as f64 / 96.0, mode,
            precise: visible.is_some(),
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use windows_sys::Win32::UI::WindowsAndMessaging::WS_OVERLAPPEDWINDOW;
    const DISPLAY: [i32; 4] = [-1920, -100, 0, 980];
    const WORK: [i32; 4] = [-1860, -100, 0, 980];
    const PET: [i32; 4] = [-1320, 220, -972, 592];
    const DWM: [i32; 4] = [-1910, -90, -1280, 900];

    fn normal() -> Snapshot {
        Snapshot {
            hwnd: std::ptr::null_mut(), pid: 17, monitor: std::ptr::null_mut(),
            rect: [-1918, -98, -1272, 908], mode: DisplayMode::Normal,
            display: DISPLAY, work: WORK, zoomed: false, full_client: false,
        }
    }

    #[test]
    fn visible_edges_are_physical_not_rescaled_or_clamped_to_work() {
        let front = normal();
        let frame = front.frame(Some(DWM), PET, 144).unwrap();
        assert_eq!(frame.bounds, DWM);
        assert_eq!(frame.work, WORK);
        assert_eq!(frame.pet_rect, PET);
        assert_eq!(frame.dpi_scale, 1.5);
        assert!(frame.precise);
        assert_eq!(frame.key, front.frame(Some(DWM), PET, 144).unwrap().key);
        assert_ne!(frame.key, front.frame(Some(DWM), PET, 96).unwrap().key);
    }

    #[test]
    fn reject_partial_stale_and_mixed_geometry() {
        let front = normal();
        assert!(front.frame(None, PET, 96).is_none());
        assert!(front.frame(Some(DWM), PET, 0).is_none());
        assert!(front.frame(Some([1, 0, 200, 300]), PET, 96).is_none());
        assert!(front.frame(Some(DWM), [0, 0, 100, 200], 96).is_none());
        assert!(front.frame(Some(DWM), [-500, 0, -500, 200], 96).is_none());
        let bad = Snapshot { work: [-2000, 0, -1, 1], ..normal() };
        assert!(bad.frame(Some(DWM), PET, 96).is_none());
    }

    #[test]
    fn only_fullscreen_can_survive_without_visible_bounds() {
        let full = Snapshot { rect: DISPLAY, mode: DisplayMode::Fullscreen, ..normal() };
        let quiet = full.frame(None, PET, 144).unwrap();
        assert!(!quiet.precise);
        assert_eq!(quiet.mode, DisplayMode::Fullscreen);
        let zoom = Snapshot { zoomed: true, mode: DisplayMode::Maximized, ..full };
        assert!(zoom.frame(None, PET, 144).is_none());
        assert_eq!(zoom.frame(Some(DISPLAY), PET, 144).unwrap().mode, DisplayMode::Maximized);
    }

    #[test]
    fn allow_unknown_apps_but_not_shell_tools_children_or_ownerless_popups() {
        let ok = |style, ex, class: &str, mode| {
            eligible(style, ex, &class.encode_utf16().collect::<Vec<_>>(), mode)
        };
        let normal = DisplayMode::Normal;
        let ordinary = WS_VISIBLE | WS_OVERLAPPEDWINDOW;
        assert!(ok(ordinary, 0, "UnknownApp", normal));
        for class in ["Shell_TrayWnd","Shell_SecondaryTrayWnd","Progman","WorkerW","#32768","tooltips_class32"] {
            assert!(!ok(ordinary, 0, class, normal));
        }
        for style in [WS_EX_TOOLWINDOW, WS_EX_NOACTIVATE, WS_EX_TRANSPARENT] {
            assert!(!ok(ordinary, style, "UnknownApp", normal));
        }
        for style in [WS_CHILD | ordinary, WS_MINIMIZE | ordinary, WS_VISIBLE | WS_POPUP, WS_OVERLAPPEDWINDOW] {
            assert!(!ok(style, 0, "UnknownApp", normal));
        }
        assert!(ok(WS_VISIBLE | WS_POPUP, 0, "FullscreenApp", DisplayMode::Fullscreen));
    }
}
