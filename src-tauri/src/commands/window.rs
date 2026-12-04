use tauri::AppHandle;

use crate::infra::window;

/// Called by the frontend once React has mounted, so the main window is only
/// revealed when there is actual content to paint.
#[tauri::command]
pub fn reveal_main_window(app: AppHandle) {
    window::reveal(&app);
}
