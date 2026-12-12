//! One Windows foreground sample. No worker thread or retained handles.
use crate::context::{checked_app, windowed, AppKind};
use std::os::windows::io::{AsRawHandle, FromRawHandle, OwnedHandle};
use windows_sys::Win32::{
    Foundation::{HANDLE, HWND, RECT},
    Graphics::Gdi::{GetMonitorInfoW, MonitorFromWindow, MONITORINFO, MONITOR_DEFAULTTONULL},
    System::{
        StationsAndDesktops::{CloseDesktop, GetUserObjectInformationW, OpenInputDesktop,
            DESKTOP_READOBJECTS, UOI_NAME},
        Threading::{GetCurrentProcessId, OpenProcess, QueryFullProcessImageNameW,
            PROCESS_QUERY_LIMITED_INFORMATION},
    },
    UI::WindowsAndMessaging::{GetForegroundWindow, GetWindowRect, GetWindowThreadProcessId,
        IsIconic, IsWindowVisible},
};

pub(crate) fn ordinary_desktop() -> bool {
    // SAFETY: a read-only, non-inherited handle; the name buffer is sized in bytes here.
    unsafe {
        let desktop = OpenInputDesktop(0, 0, DESKTOP_READOBJECTS);
        if desktop.is_null() { return false; }
        let mut name = [0u16; 16];
        let mut bytes = 0;
        let ok = GetUserObjectInformationW(desktop, UOI_NAME, name.as_mut_ptr().cast(),
            std::mem::size_of_val(&name) as u32, &mut bytes);
        CloseDesktop(desktop);
        ok != 0 && name.iter().take_while(|&&x| x != 0).copied().eq("Default".encode_utf16())
    }
}

fn bounds(r: RECT) -> [i32;4] { [r.left,r.top,r.right,r.bottom] }

pub fn sample() -> Option<AppKind> {
    // Production has only this source. Never accept a window identifier through IPC.
    recognize_snapshot(|| unsafe { GetForegroundWindow() })
}

pub(super) fn recognize_snapshot(current: impl Fn() -> HWND) -> Option<AppKind> {
    inspect_snapshot(current, |_, _, image, _| checked_app(image))
}

// Only a native callback can borrow the verified foreground identity. Do not retain it.
pub(super) fn inspect_foreground<T>(
    inspect: impl FnOnce(HWND, HANDLE, &[u16], &dyn Fn() -> bool) -> Option<T>,
) -> Option<T> {
    inspect_snapshot(|| unsafe { GetForegroundWindow() }, inspect)
}

fn inspect_snapshot<T>(
    current: impl Fn() -> HWND,
    inspect: impl FnOnce(HWND, HANDLE, &[u16], &dyn Fn() -> bool) -> Option<T>,
) -> Option<T> {
    if !ordinary_desktop() { return None; }
    // SAFETY: Windows owns the borrowed foreground window and monitor. Results and
    // lengths are checked; OwnedHandle closes the limited-query handle on every path.
    unsafe {
        let hwnd = current();
        if hwnd.is_null() || IsWindowVisible(hwnd) == 0 || IsIconic(hwnd) != 0 { return None; }
        let mut rect = RECT::default();
        let mut info = MONITORINFO::default();
        info.cbSize = std::mem::size_of::<MONITORINFO>() as u32;
        let monitor = MonitorFromWindow(hwnd, MONITOR_DEFAULTTONULL);
        if monitor.is_null() || GetWindowRect(hwnd, &mut rect) == 0
            || GetMonitorInfoW(monitor, &mut info) == 0
            || !windowed(bounds(rect),bounds(info.rcMonitor)) { return None; }
        let mut pid = 0;
        if GetWindowThreadProcessId(hwnd, &mut pid) == 0 || pid == 0
            || pid == GetCurrentProcessId() || hwnd != current() { return None; }
        let process = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, 0, pid);
        if process.is_null() { return None; }
        let process = OwnedHandle::from_raw_handle(process);
        let mut image = [0u16; 1024];
        let mut len = image.len() as u32;
        let valid = std::cell::Cell::new(true);
        let still_current = || {
            let mut owner = 0;
            let ok = valid.get() && hwnd == current()
                && GetWindowThreadProcessId(hwnd, &mut owner) != 0 && owner == pid;
            valid.set(ok); // Once focus is lost, never revive an in-flight sample.
            ok
        };
        if QueryFullProcessImageNameW(process.as_raw_handle(), 0, image.as_mut_ptr(), &mut len) == 0
            || !still_current() { return None; }
        let result = inspect(hwnd, process.as_raw_handle(), image.get(..len as usize)?, &still_current)?;
        still_current().then_some(result)
    }
}
