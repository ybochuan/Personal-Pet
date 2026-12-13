//! One Windows foreground sample. No worker thread or retained handles.
use crate::context::{checked_app, display_mode, near_side, AppKind, DisplayMode, Observation, WindowFrame};
use std::{collections::hash_map::RandomState, hash::BuildHasher, sync::LazyLock};
use std::os::windows::io::{AsRawHandle, FromRawHandle, OwnedHandle};
use windows_sys::Win32::{
    Foundation::{HANDLE, HWND, RECT},
    Graphics::Gdi::{GetMonitorInfoW, MonitorFromWindow, HMONITOR, MONITORINFO, MONITOR_DEFAULTTONULL},
    System::{
        StationsAndDesktops::{CloseDesktop, GetUserObjectInformationW, OpenInputDesktop,
            DESKTOP_READOBJECTS, UOI_NAME},
        Threading::{GetCurrentProcessId, OpenProcess, QueryFullProcessImageNameW,
            PROCESS_QUERY_LIMITED_INFORMATION},
    },
    UI::WindowsAndMessaging::{GetClientRect, GetDesktopWindow, GetForegroundWindow, GetShellWindow,
        GetWindowRect, GetWindowThreadProcessId, IsIconic, IsWindowVisible, IsZoomed},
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
    snapshot(&current)?.inspect(current, |_, _, image, _| checked_app(image))
}

// Only a native callback can borrow the verified foreground identity. Do not retain it.
pub(super) fn inspect_foreground<T>(
    inspect: impl FnOnce(HWND, HANDLE, &[u16], &dyn Fn() -> bool) -> Option<T>,
) -> Option<T> {
    let current = || unsafe { GetForegroundWindow() };
    snapshot(&current)?.inspect(current, inspect)
}

// No second foreground lookup loop. Only the main pet handle, obtained by
// native code, is used to compare the two windows on their actual monitor.
pub fn observation(pet: Option<HWND>) -> Option<Observation> {
    let current = || unsafe { GetForegroundWindow() };
    let front = snapshot(&current)?;
    let same_display = pet.filter(|h| unsafe {
        MonitorFromWindow(*h, MONITOR_DEFAULTTONULL) == front.monitor
    });
    if front.mode == DisplayMode::Fullscreen {
        // Never inspect the process, name or icon of a full-screen application.
        return (same_display.is_some() && front.hwnd == current()).then_some(Observation::Fullscreen);
    }
    let mut pet_rect = RECT::default();
    let measured = same_display.is_some_and(|h| unsafe { GetWindowRect(h, &mut pet_rect) != 0 });
    let app = front.inspect(current, |_, _, image, _| checked_app(image))?;
    let frame = (measured && app != AppKind::Other).then(|| {
        static SALT: LazyLock<RandomState> = LazyLock::new(RandomState::new);
        WindowFrame {
            key: SALT.hash_one((front.hwnd as usize, front.pid)),
            bounds: front.rect,
            maximized: front.mode == DisplayMode::Maximized,
            side: near_side(front.rect, bounds(pet_rect)),
        }
    });
    Some(Observation::App(app, frame))
}

#[path = "foreground_contact.rs"]
mod contact;
pub use contact::ContactFrame;

// Caller enforces the separate interaction grant and native sampling budget.
// This path does not inspect the executable, category or icon.
pub fn sample_contact(pet: Option<HWND>) -> Option<ContactFrame> {
    let pet = pet.filter(|h| !h.is_null())?;
    let current=|| unsafe { GetForegroundWindow() };
    let front=snapshot(&current)?;
    front.contact(pet, || current()==front.hwnd)
}

// The pet can be foreground while being dragged. Only in that case, inspect
// the next eligible windows in Z order; a closer obstruction blocks lower ones.
pub(crate) fn sample_top_behind_pet(pet: Option<HWND>, classify: impl Fn(ContactFrame)->(bool,bool)) -> Option<ContactFrame> {
    use windows_sys::Win32::UI::WindowsAndMessaging::{GetWindow,GW_HWNDNEXT};
    let pet=pet.filter(|h| !h.is_null())?;
    let current=|| unsafe { GetForegroundWindow() };
    if !ordinary_desktop() || current()!=pet { return None; }
    let mut hwnd=pet;
    for _ in 0..20 {
        hwnd=unsafe { GetWindow(hwnd,GW_HWNDNEXT) };
        if hwnd.is_null() || current()!=pet { break; }
        let Some(front)=snapshot_window(hwnd) else {continue};
        let Some(frame)=front.contact(pet,||current()==pet) else {continue};
        let (support,obstruction)=classify(frame);
        if support && frame.mode==DisplayMode::Normal { return Some(frame); }
        if obstruction { break; }
    }
    None
}

// Borrowed only during one native tick; never stored in the gate.
struct Snapshot {
    hwnd: HWND,
    pid: u32,
    monitor: HMONITOR,
    rect: [i32;4],
    mode: DisplayMode,
    display: [i32;4],
    work: [i32;4],
    zoomed: bool,
    full_client: bool,
}

fn snapshot(current: &impl Fn() -> HWND) -> Option<Snapshot> {
    if !ordinary_desktop() { return None; }
    let hwnd=current();
    let frame=snapshot_window(hwnd)?;
    (hwnd==current()).then_some(frame)
}
fn snapshot_window(hwnd:HWND)->Option<Snapshot> {
    // SAFETY: all windows and monitors are borrowed. Only a visible, non-minimized
    // foreground window on a real monitor can reach the optional process probe.
    unsafe {
        if hwnd.is_null() || hwnd == GetShellWindow() || hwnd == GetDesktopWindow()
            || IsWindowVisible(hwnd) == 0 || IsIconic(hwnd) != 0 { return None; }
        let mut pid = 0;
        if GetWindowThreadProcessId(hwnd, &mut pid) == 0 || pid == 0
            || pid == GetCurrentProcessId() { return None; }
        let mut rect = RECT::default();
        let mut info = MONITORINFO::default();
        info.cbSize = std::mem::size_of::<MONITORINFO>() as u32;
        let monitor = MonitorFromWindow(hwnd, MONITOR_DEFAULTTONULL);
        if monitor.is_null() || GetWindowRect(hwnd, &mut rect) == 0
            || GetMonitorInfoW(monitor, &mut info) == 0 { return None; }
        let display = info.rcMonitor;
        let zoomed = IsZoomed(hwnd) != 0;
        let mut client = RECT::default();
        // An unmeasurable client on a monitor-covering window stays quiet.
        let full_client = zoomed && (GetClientRect(hwnd, &mut client) == 0 ||
            (client.right >= display.right.saturating_sub(display.left)
                && client.bottom >= display.bottom.saturating_sub(display.top)));
        let mode = display_mode(bounds(rect), bounds(display), zoomed, full_client)?;
        Some(Snapshot {
            hwnd, pid, monitor, rect: bounds(rect), mode,
            display: bounds(display), work: bounds(info.rcWork), zoomed, full_client,
        })
    }
}

impl Snapshot {
    fn inspect<T>(&self, current: impl Fn() -> HWND,
        inspect: impl FnOnce(HWND, HANDLE, &[u16], &dyn Fn() -> bool) -> Option<T>,
    ) -> Option<T> {
        let (hwnd, pid) = (self.hwnd, self.pid);
        if self.mode == DisplayMode::Fullscreen || hwnd != current() { return None; }
        // SAFETY: lengths are checked; OwnedHandle closes the limited-query handle on every path.
        unsafe {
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
}
