//! Read-only display geometry for manual edge docking. No screen names or handles.
use serde::Serialize;
use tauri::WebviewWindow;

#[derive(Serialize)]
struct Rect {
    x: i32,
    y: i32,
    w: u32,
    h: u32,
}

#[derive(Serialize)]
pub struct EdgeMonitor {
    bounds: Rect,
    work: Rect,
    dpi: f64,
}

#[tauri::command]
pub async fn edge_dock_monitors(window: WebviewWindow) -> Result<Vec<EdgeMonitor>, String> {
    if window.label() != "main" {
        return Err("Not the compact window".into());
    }
    let monitors = window.available_monitors().map_err(|e| e.to_string())?;
    Ok(monitors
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
            }
        })
        .collect())
}
