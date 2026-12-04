use std::time::Duration;

use tauri::Manager;

use crate::infra::window;

const SPLASH_TIMEOUT: Duration = Duration::from_secs(15);
const WINDOW_SCALE: f64 = 0.8;

pub fn setup(app: &tauri::App) -> Result<(), Box<dyn std::error::Error>> {
    size_main_window(app);
    spawn_splash_fallback(app.handle().clone());

    Ok(())
}

fn size_main_window(app: &tauri::App) {
    let Some(window) = app.get_webview_window("main") else {
        return;
    };

    let Ok(Some(monitor)) = window.current_monitor() else {
        return;
    };

    let size = monitor.size();
    let width = (f64::from(size.width) * WINDOW_SCALE).round() as u32;
    let height = (f64::from(size.height) * WINDOW_SCALE).round() as u32;

    let _ = window.set_size(tauri::PhysicalSize::new(width, height));
    let _ = window.center();
}

/// Safety net: never leave the user stuck on the splash window if the
/// frontend fails to boot.
fn spawn_splash_fallback(handle: tauri::AppHandle) {
    std::thread::spawn(move || {
        std::thread::sleep(SPLASH_TIMEOUT);

        if handle.get_webview_window("splash").is_none() {
            return;
        }

        if let Some(window) = handle.get_webview_window("main") {
            window::show_and_focus(&window);
        }
        window::close_splash(&handle);
    });
}
