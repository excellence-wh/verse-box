export interface CloudConfig {
  owner: string
  repo: string
  branch: string
  path: string
}

export interface CloudSettings {
  config: CloudConfig
  tokenConfigured: boolean
}

export interface GithubConnection {
  login: string
  owner: string
  repo: string
  branch: string
  defaultBranch: string
  private: boolean
}

export interface LocalWorld {
  instanceId: string
  instanceName: string
  name: string
  path: string
  sizeBytes: number
  modifiedAt: number
}

export interface RemoteBackup {
  name: string
  path: string
  sha: string
  sizeBytes: number
}

export interface UploadResult {
  world: LocalWorld
  backup: RemoteBackup
}

export interface RestoredWorld {
  instanceId: string
  instanceName: string
  name: string
  path: string
  sizeBytes: number
  modifiedAt: number
}

export type CloudProgressPhase = 'zip' | 'upload' | 'done'

export interface CloudProgress {
  instanceId: string
  worldName: string
  phase: CloudProgressPhase
  message: string | null
}
