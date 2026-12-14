import { invoke, isTauri } from '@tauri-apps/api/core'
import type {
  CloudConfig,
  CloudSettings,
  GithubConnection,
  LocalWorld,
  RemoteBackup,
  RestoredWorld,
  UploadResult,
} from '../types'

const CONFIG_KEY = 'verse-box.cloud-config'
const DEFAULT_CONFIG: CloudConfig = {
  owner: '',
  repo: '',
  branch: 'main',
  path: 'verse-box-worlds',
}

function readLocalConfig(): CloudConfig {
  try {
    const raw = window.localStorage.getItem(CONFIG_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<CloudConfig>
      return {
        ...DEFAULT_CONFIG,
        ...parsed,
        branch: parsed.branch?.trim() || DEFAULT_CONFIG.branch,
        path: parsed.path?.trim() || DEFAULT_CONFIG.path,
      }
    }
  } catch {
    // Ignore invalid preview data.
  }

  return DEFAULT_CONFIG
}

function writeLocalConfig(config: CloudConfig): void {
  window.localStorage.setItem(CONFIG_KEY, JSON.stringify(config))
}

function localSettings(): CloudSettings {
  return { config: readLocalConfig(), tokenConfigured: false }
}

export async function fetchCloudSettings(): Promise<CloudSettings> {
  if (!isTauri()) {
    return localSettings()
  }

  return invoke<CloudSettings>('get_cloud_settings')
}

export async function saveCloudConfig(config: CloudConfig): Promise<CloudSettings> {
  if (!isTauri()) {
    const next: CloudConfig = {
      owner: config.owner.trim(),
      repo: config.repo.trim(),
      branch: config.branch.trim() || DEFAULT_CONFIG.branch,
      path: config.path.trim() || DEFAULT_CONFIG.path,
    }
    writeLocalConfig(next)
    return { config: next, tokenConfigured: false }
  }

  return invoke<CloudSettings>('save_cloud_config', { config })
}

export async function saveGithubToken(token: string): Promise<CloudSettings> {
  if (!isTauri()) {
    throw new Error('GitHub cloud storage is only available in the desktop app.')
  }

  return invoke<CloudSettings>('save_github_token', { token })
}

export async function clearGithubToken(): Promise<CloudSettings> {
  if (!isTauri()) {
    return localSettings()
  }

  return invoke<CloudSettings>('clear_github_token')
}

export async function testGithubConnection(): Promise<GithubConnection> {
  if (!isTauri()) {
    throw new Error('GitHub cloud storage is only available in the desktop app.')
  }

  return invoke<GithubConnection>('test_github_connection')
}

export async function fetchLocalWorlds(): Promise<LocalWorld[]> {
  if (!isTauri()) {
    return []
  }

  return invoke<LocalWorld[]>('list_local_worlds')
}

export async function fetchRemoteBackups(): Promise<RemoteBackup[]> {
  if (!isTauri()) {
    return []
  }

  return invoke<RemoteBackup[]>('list_remote_backups')
}

export async function uploadWorld(instanceId: string, worldName: string): Promise<UploadResult> {
  if (!isTauri()) {
    throw new Error('Uploading worlds is only available in the desktop app.')
  }

  return invoke<UploadResult>('upload_world', { instanceId, worldName })
}

export async function restoreWorld(instanceId: string, remotePath: string): Promise<RestoredWorld> {
  if (!isTauri()) {
    throw new Error('Restoring worlds is only available in the desktop app.')
  }

  return invoke<RestoredWorld>('restore_world', { instanceId, remotePath })
}

export async function deleteRemoteBackup(remotePath: string): Promise<void> {
  if (!isTauri()) {
    throw new Error('Deleting backups is only available in the desktop app.')
  }

  return invoke<void>('delete_remote_backup', { remotePath })
}
