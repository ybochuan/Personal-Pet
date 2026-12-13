//! Read-only display geometry for manual edge docking. No screen names or handles.
use serde::Serialize;
use tauri::WebviewWindow;

#[derive(Clone, Copy, PartialEq, Serialize)]
struct Rect {
    x: i32,
    y: i32,
    w: u32,
    h: u32,
}

#[derive(Clone, Copy, Serialize)]
pub struct EdgeMonitor {
    bounds: Rect,
    work: Rect,
    dpi: f64,
    #[cfg(windows)]
    #[serde(rename = "autoHide")]
    auto_hide: Option<AutoHide>,
}

#[cfg(windows)]
#[derive(Clone, Copy, Serialize)]
struct AutoHide {
    left: bool,
    top: bool,
    right: bool,
    bottom: bool,
}

#[tauri::command]
pub async fn edge_dock_monitors(window: WebviewWindow) -> Result<Vec<EdgeMonitor>, String> {
    if window.label() != "main" {
        return Err("Not the compact window".into());
    }
    let monitors = window.available_monitors().map_err(|e| e.to_string())?;
    let monitors: Vec<_> = monitors
        .iter()
        .map(|m| {
            let work = m.work_area();
            EdgeMonitor {
                bounds: Rect {
                    x: m.position().x,
                    y: m.position().y,
                    w: m.size().width,
                    h: m.size().height,
                },
                work: Rect {
                    x: work.position.x,
                    y: work.position.y,
                    w: work.size.width,
                    h: work.size.height,
                },
                dpi: m.scale_factor(),
                #[cfg(windows)]
                auto_hide: None,
            }
        })
        .collect();
    #[cfg(windows)]
    let monitors = tauri::async_runtime::spawn_blocking(move || appbar::annotate(monitors))
        .await.map_err(|e| e.to_string())?;
    Ok(monitors)
}

#[cfg(windows)]
mod appbar {
    use super::{AutoHide, EdgeMonitor, Rect};
    use std::{mem::size_of, sync::Mutex, time::{Duration, Instant}};
    use windows_sys::Win32::{
        Foundation::RECT,
        UI::{Shell::{SHAppBarMessage, APPBARDATA, ABE_LEFT, ABE_TOP, ABE_RIGHT, ABE_BOTTOM,
                ABM_GETAUTOHIDEBAREX, ABM_GETSTATE, ABM_GETTASKBARPOS, ABS_AUTOHIDE},
            WindowsAndMessaging::GetShellWindow},
    };

    fn reusable(old: &[EdgeMonitor], new: &[EdgeMonitor], age: Duration) -> bool {
        age < Duration::from_secs(1) && old.len() == new.len() && old.iter().zip(new)
            .all(|(a,b)| a.bounds == b.bounds && a.work == b.work && a.dpi == b.dpi)
    }

    fn edges([left, top, right, bottom]: [bool; 4], system_auto_hide: bool) -> Option<AutoHide> {
        // The Shell can also return NULL on failure. A known auto-hide setting
        // without a corresponding edge must never authorize docking.
        (!system_auto_hide || left || top || right || bottom)
            .then_some(AutoHide { left, top, right, bottom })
    }

    fn query(rect: Rect, system_auto_hide: bool) -> Option<AutoHide> {
        let rc = RECT {
            left: rect.x, top: rect.y,
            right: rect.x.checked_add_unsigned(rect.w)?,
            bottom: rect.y.checked_add_unsigned(rect.h)?,
        };
        let registered = [ABE_LEFT, ABE_TOP, ABE_RIGHT, ABE_BOTTOM].map(|edge| {
            let mut data = APPBARDATA {
                cbSize: size_of::<APPBARDATA>() as u32, uEdge: edge, rc, ..Default::default()
            };
            // SAFETY: read-only query; no returned appbar handle is retained.
            unsafe { SHAppBarMessage(ABM_GETAUTOHIDEBAREX, &mut data) != 0 }
        });
        edges(registered, system_auto_hide)
    }

    // On demand only, never part of the foreground or pointer sampling loop.
    pub(super) fn annotate(mut screens: Vec<EdgeMonitor>) -> Vec<EdgeMonitor> {
        static LAST: Mutex<Option<(Instant, Vec<EdgeMonitor>)>> = Mutex::new(None);
        let Ok(mut last) = LAST.lock() else { return screens; };
        if let Some((at, old)) = last.as_ref() {
            if reusable(old, &screens, at.elapsed()) { return old.clone(); }
        }
        let mut data = APPBARDATA { cbSize: size_of::<APPBARDATA>() as u32, ..Default::default() };
        // SAFETY: correctly sized local buffers. An unavailable taskbar is
        // reported as unknown, not as permission to hide on every edge.
        let auto = unsafe {
            if GetShellWindow().is_null() || SHAppBarMessage(ABM_GETTASKBARPOS, &mut data) == 0 {
                return screens;
            }
            SHAppBarMessage(ABM_GETSTATE, &mut data) & ABS_AUTOHIDE as usize != 0
        };
        for screen in &mut screens { screen.auto_hide = query(screen.bounds, auto); }
        *last = Some((Instant::now(), screens.clone()));
        screens
    }

    #[test]
    fn no_stale_edges_after_timeout_topology_work_or_dpi_change() {
        let bounds = Rect { x: -1920, y: -100, w: 1920, h: 1080 };
        let m = EdgeMonitor { bounds, work: bounds, dpi: 1.5, auto_hide: None };
        let age = Duration::from_millis(999);
        assert!(reusable(&[m], &[m], age));
        assert!(!reusable(&[m], &[m], Duration::from_secs(1)));
        assert!(!reusable(&[m], &[m, m], age));
        assert!(!reusable(&[m], &[EdgeMonitor { dpi: 1.0, ..m }], age));
        assert!(!reusable(&[m], &[EdgeMonitor { work: Rect { h: 1040, ..bounds }, ..m }], age));
        assert!(!reusable(&[m], &[EdgeMonitor { bounds: Rect { x: 0, ..bounds }, ..m }], age));
    }

    #[test]
    fn unlocated_auto_hide_is_unknown_not_four_safe_edges() {
        assert!(edges([false; 4], true).is_none());
        assert!(edges([false; 4], false).is_some());
        let bar = edges([false, true, true, false], true).unwrap();
        assert!(!bar.left && bar.top && bar.right && !bar.bottom);
    }
}
