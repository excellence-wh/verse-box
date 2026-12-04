use std::time::Duration;

use tauri::{AppHandle, Manager, WebviewWindow};

const REVEAL_DELAY: Duration = Duration::from_millis(120);

pub fn show_and_focus(window: &WebviewWindow) {
    let _ = window.show();
    let _ = window.set_focus();
}

pub fn close_splash(app: &AppHandle) {
    if let Some(splash) = app.get_webview_window("splash") {
        let _ = splash.close();
    }
}

pub fn reveal(app: &AppHandle) {
    let Some(main) = app.get_webview_window("main") else {
        close_splash(app);
        return;
    };

    show_and_focus(&main);

    if app.get_webview_window("splash").is_none() {
        return;
    }

    let app = app.clone();
    std::thread::spawn(move || {
        std::thread::sleep(REVEAL_DELAY);
        close_splash(&app);
    });
}
