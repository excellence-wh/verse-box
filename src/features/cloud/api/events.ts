import { isTauri } from '@tauri-apps/api/core'
import { listen, type UnlistenFn } from '@tauri-apps/api/event'
import type { CloudProgress } from '../types'

export function onCloudProgress(handler: (progress: CloudProgress) => void): Promise<UnlistenFn> {
  if (!isTauri()) {
    return Promise.resolve(() => {})
  }

  return listen<CloudProgress>('cloud://progress', (event) => {
    handler(event.payload)
  })
}
