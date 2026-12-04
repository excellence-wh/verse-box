use std::sync::Mutex;

#[derive(Default)]
pub struct AppState {
    pub running_instance: Mutex<Option<String>>,
}
