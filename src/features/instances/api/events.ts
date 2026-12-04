import { isTauri } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";

export interface InstallProgress {
  instanceId: string;
  stage: string;
  current: number;
  total: number;
  message: string | null;
}

export interface GameLog {
  instanceId: string;
  stream: string;
  line: string;
}

export interface GameExit {
  instanceId: string;
  code: number | null;
}

export function onInstallProgress(
  handler: (progress: InstallProgress) => void,
): Promise<UnlistenFn> {
  if (!isTauri()) {
    return Promise.resolve(() => {});
  }

  return listen<InstallProgress>("install://progress", (event) => {
    handler(event.payload);
  });
}

export function onGameLog(handler: (log: GameLog) => void): Promise<UnlistenFn> {
  if (!isTauri()) {
    return Promise.resolve(() => {});
  }

  return listen<GameLog>("game://log", (event) => {
    handler(event.payload);
  });
}

export function onGameExit(handler: (exit: GameExit) => void): Promise<UnlistenFn> {
  if (!isTauri()) {
    return Promise.resolve(() => {});
  }

  return listen<GameExit>("game://exited", (event) => {
    handler(event.payload);
  });
}
