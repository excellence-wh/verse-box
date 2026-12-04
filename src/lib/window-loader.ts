import { invoke, isTauri } from "@tauri-apps/api/core";

const MIN_SPLASH_MS = 450;
const startedAt = performance.now();

let revealPromise: Promise<void> | undefined;

async function reveal(): Promise<void> {
  if (!isTauri()) return;

  try {
    await document.fonts?.ready;
  } catch {
    // Font loading failures should not block the window from opening.
  }

  const remaining = MIN_SPLASH_MS - (performance.now() - startedAt);
  if (remaining > 0) {
    await new Promise((resolve) => setTimeout(resolve, remaining));
  }

  try {
    await invoke("reveal_main_window");
  } catch {
    // The Rust side has its own timeout fallback.
  }
}

/** Reveals the main window and closes the splash window. Safe to call twice. */
export function revealMainWindow(): Promise<void> {
  revealPromise ??= reveal();
  return revealPromise;
}
