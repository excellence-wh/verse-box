import { useCallback, useEffect, useState } from 'react'
import {
  clearGithubToken,
  deleteRemoteBackup,
  fetchCloudSettings,
  fetchLocalWorlds,
  fetchRemoteBackups,
  restoreWorld,
  saveCloudConfig,
  saveGithubToken,
  testGithubConnection,
  uploadWorld,
} from '../api/cloud'
import { onCloudProgress } from '../api/events'
import type {
  CloudConfig,
  CloudProgress,
  CloudSettings,
  GithubConnection,
  LocalWorld,
  RemoteBackup,
  RestoredWorld,
  UploadResult,
} from '../types'
import { cloudErrorMessage } from '../utils'

function isReady(settings: CloudSettings | null): boolean {
  return Boolean(
    settings?.tokenConfigured && settings.config.owner.trim() && settings.config.repo.trim()
  )
}

function worldKey(instanceId: string, worldName: string): string {
  return `${instanceId}:${worldName}`
}

export function useCloud() {
  const [settings, setSettings] = useState<CloudSettings | null>(null)
  const [worlds, setWorlds] = useState<LocalWorld[]>([])
  const [backups, setBackups] = useState<RemoteBackup[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [isRefreshingWorlds, setIsRefreshingWorlds] = useState(false)
  const [isRefreshingBackups, setIsRefreshingBackups] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [uploadProgress, setUploadProgress] = useState<CloudProgress | null>(null)
  const [uploadingKey, setUploadingKey] = useState<string | null>(null)
  const [restoringPath, setRestoringPath] = useState<string | null>(null)
  const [deletingPath, setDeletingPath] = useState<string | null>(null)

  const loadBackups = useCallback(async (current: CloudSettings | null) => {
    if (!isReady(current)) {
      setBackups([])
      return
    }

    setIsRefreshingBackups(true)
    try {
      setBackups(await fetchRemoteBackups())
    } catch (backupError) {
      setError(cloudErrorMessage(backupError))
    } finally {
      setIsRefreshingBackups(false)
    }
  }, [])

  useEffect(() => {
    let cancelled = false

    void (async () => {
      try {
        const [nextSettings, nextWorlds] = await Promise.all([
          fetchCloudSettings(),
          fetchLocalWorlds(),
        ])
        if (cancelled) return

        setSettings(nextSettings)
        setWorlds(nextWorlds)
        if (isReady(nextSettings)) {
          try {
            const nextBackups = await fetchRemoteBackups()
            if (!cancelled) setBackups(nextBackups)
          } catch (backupError) {
            if (!cancelled) setError(cloudErrorMessage(backupError))
          }
        }
      } catch (loadError) {
        if (!cancelled) setError(cloudErrorMessage(loadError))
      } finally {
        if (!cancelled) setIsLoading(false)
      }
    })()

    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    let disposed = false
    let unlisten: (() => void) | null = null

    void onCloudProgress((progress) => {
      setUploadProgress(progress)
    }).then((stop) => {
      if (disposed) {
        stop()
      } else {
        unlisten = stop
      }
    })

    return () => {
      disposed = true
      unlisten?.()
    }
  }, [])

  const saveConfig = useCallback(
    async (config: CloudConfig) => {
      setError(null)
      try {
        const next = await saveCloudConfig(config)
        setSettings(next)
        await loadBackups(next)
        return next
      } catch (saveError) {
        setError(cloudErrorMessage(saveError))
        return null
      }
    },
    [loadBackups]
  )

  const saveToken = useCallback(
    async (token: string) => {
      setError(null)
      try {
        const next = await saveGithubToken(token)
        setSettings(next)
        await loadBackups(next)
        return next
      } catch (saveError) {
        setError(cloudErrorMessage(saveError))
        return null
      }
    },
    [loadBackups]
  )

  const clearToken = useCallback(async () => {
    setError(null)
    try {
      const next = await clearGithubToken()
      setSettings(next)
      setBackups([])
      return next
    } catch (clearError) {
      setError(cloudErrorMessage(clearError))
      return null
    }
  }, [])

  const testConnection = useCallback(async (): Promise<GithubConnection | null> => {
    setError(null)
    try {
      return await testGithubConnection()
    } catch (testError) {
      setError(cloudErrorMessage(testError))
      return null
    }
  }, [])

  const refreshWorlds = useCallback(async () => {
    setError(null)
    setIsRefreshingWorlds(true)
    try {
      setWorlds(await fetchLocalWorlds())
    } catch (refreshError) {
      setError(cloudErrorMessage(refreshError))
    } finally {
      setIsRefreshingWorlds(false)
    }
  }, [])

  const refreshBackups = useCallback(async () => {
    setError(null)
    await loadBackups(settings)
  }, [loadBackups, settings])

  const upload = useCallback(
    async (instanceId: string, worldName: string): Promise<UploadResult | null> => {
      setError(null)
      setUploadProgress(null)
      setUploadingKey(worldKey(instanceId, worldName))

      try {
        const result = await uploadWorld(instanceId, worldName)
        setWorlds((current) =>
          current.map((world) =>
            world.instanceId === instanceId && world.name === worldName ? result.world : world
          )
        )
        await loadBackups(settings)
        return result
      } catch (uploadError) {
        setError(cloudErrorMessage(uploadError))
        return null
      } finally {
        setUploadingKey(null)
        setUploadProgress(null)
      }
    },
    [loadBackups, settings]
  )

  const restore = useCallback(
    async (instanceId: string, remotePath: string): Promise<RestoredWorld | null> => {
      setError(null)
      setRestoringPath(remotePath)

      try {
        const restored = await restoreWorld(instanceId, remotePath)
        setWorlds(await fetchLocalWorlds())
        return restored
      } catch (restoreError) {
        setError(cloudErrorMessage(restoreError))
        return null
      } finally {
        setRestoringPath(null)
      }
    },
    []
  )

  const removeBackup = useCallback(async (remotePath: string) => {
    setError(null)
    setDeletingPath(remotePath)

    try {
      await deleteRemoteBackup(remotePath)
      setBackups((current) => current.filter((backup) => backup.path !== remotePath))
      return true
    } catch (deleteError) {
      setError(cloudErrorMessage(deleteError))
      return false
    } finally {
      setDeletingPath(null)
    }
  }, [])

  return {
    settings,
    worlds,
    backups,
    isLoading,
    isRefreshingWorlds,
    isRefreshingBackups,
    error,
    uploadProgress,
    uploadingKey,
    restoringPath,
    deletingPath,
    isReady: isReady(settings),
    saveConfig,
    saveToken,
    clearToken,
    testConnection,
    refreshWorlds,
    refreshBackups,
    upload,
    restore,
    removeBackup,
    clearError: () => setError(null),
  }
}
