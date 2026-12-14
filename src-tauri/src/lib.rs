mod bootstrap;
mod commands;
mod domain;
mod infra;
mod services;
mod state;
mod tray;

pub mod error;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .manage(state::AppState::default())
        .plugin(tauri_plugin_opener::init())
        .setup(|app| {
            bootstrap::setup(app)?;
            tray::setup(app)?;
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::window::reveal_main_window,
            commands::profiles::list_profiles,
            commands::profiles::add_offline_profile,
            commands::profiles::remove_profile,
            commands::profiles::set_active_profile,
            commands::profiles::save_profile_skin,
            commands::profiles::read_profile_skin,
            commands::profiles::set_active_profile_skin,
            commands::profiles::delete_profile_skin,
            commands::instances::list_instances,
            commands::instances::create_instance,
            commands::instances::remove_instance,
            commands::instances::set_active_instance,
            commands::launcher::install_instance,
            commands::launcher::launch_instance,
            commands::launcher::list_minecraft_versions,
            commands::marketplace::search_marketplace,
            commands::marketplace::get_marketplace_project,
            commands::marketplace::get_marketplace_versions,
            commands::marketplace::install_marketplace_version,
            commands::cloud::get_cloud_settings,
            commands::cloud::save_cloud_config,
            commands::cloud::save_github_token,
            commands::cloud::clear_github_token,
            commands::cloud::test_github_connection,
            commands::cloud::list_local_worlds,
            commands::cloud::list_remote_backups,
            commands::cloud::upload_world,
            commands::cloud::restore_world,
            commands::cloud::delete_remote_backup
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
