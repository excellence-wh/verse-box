import { useLingui } from '@lingui/react/macro'
import { Cloud } from 'lucide-react'
import { useToast } from 'puxel'
import { useEffect, useState } from 'react'
import {
  GithubSettingsCard,
  RemoteBackupsCard,
  WorldsCard,
  useCloud,
  type CloudConfig,
  type GithubConnection,
} from '@/features/cloud'
import { useInstances } from '@/features/instances'
import './cloud-page.css'

export function CloudPage() {
  const { t } = useLingui()
  const { toast } = useToast()
  const { instances, activeInstance } = useInstances()
  const cloud = useCloud()
  const [connection, setConnection] = useState<GithubConnection | null>(null)
  const [selectedInstanceId, setSelectedInstanceId] = useState('')
  const [isSavingConfig, setIsSavingConfig] = useState(false)
  const [isSavingToken, setIsSavingToken] = useState(false)
  const [isClearingToken, setIsClearingToken] = useState(false)
  const [isTesting, setIsTesting] = useState(false)

  useEffect(() => {
    if (selectedInstanceId) return
    setSelectedInstanceId(activeInstance?.id ?? instances[0]?.id ?? '')
  }, [activeInstance, instances, selectedInstanceId])

  const handleSaveConfig = async (config: CloudConfig) => {
    setIsSavingConfig(true)
    try {
      const next = await cloud.saveConfig(config)
      if (next) {
        setConnection(null)
        toast(t`Repository settings saved.`, { variant: 'success' })
      }
      return next
    } finally {
      setIsSavingConfig(false)
    }
  }

  const handleSaveToken = async (token: string) => {
    setIsSavingToken(true)
    try {
      const next = await cloud.saveToken(token)
      if (next) {
        setConnection(null)
        toast(t`GitHub token saved.`, { variant: 'success' })
      }
      return next
    } finally {
      setIsSavingToken(false)
    }
  }

  const handleClearToken = async () => {
    setIsClearingToken(true)
    try {
      const next = await cloud.clearToken()
      if (next) {
        setConnection(null)
      }
      return next
    } finally {
      setIsClearingToken(false)
    }
  }

  const handleTestConnection = async () => {
    setIsTesting(true)
    try {
      const result = await cloud.testConnection()
      setConnection(result)
      if (result) {
        toast(t`Connected to ${result.owner}/${result.repo}.`, {
          variant: 'success',
        })
      }
      return result
    } finally {
      setIsTesting(false)
    }
  }

  const handleUpload = async (instanceId: string, worldName: string) => {
    const result = await cloud.upload(instanceId, worldName)
    if (result) {
      toast(t`${worldName} was uploaded to GitHub.`, { variant: 'success' })
    }
  }

  const handleRestore = async (instanceId: string, remotePath: string) => {
    const result = await cloud.restore(instanceId, remotePath)
    if (result) {
      toast(t`${result.name} was restored.`, { variant: 'success' })
    }
  }

  const handleDelete = async (remotePath: string) => {
    const removed = await cloud.removeBackup(remotePath)
    if (removed) {
      toast(t`Backup deleted from GitHub.`, { variant: 'success' })
    }
  }

  return (
    <section className="cloud-page">
      <header className="cloud-head">
        <span className="cloud-icon" aria-hidden="true">
          <Cloud />
        </span>
        <div>
          <h1 className="cloud-title">{t`Cloud storage`}</h1>
          <p className="cloud-description">
            {t`Back up your Minecraft worlds to a GitHub repository and restore them later.`}
          </p>
        </div>
      </header>

      {cloud.error ? (
        <p className="cloud-error" role="alert">
          {cloud.error}
        </p>
      ) : null}

      <div className="cloud-grid">
        <GithubSettingsCard
          settings={cloud.settings}
          connection={connection}
          isSavingConfig={isSavingConfig}
          isSavingToken={isSavingToken}
          isClearingToken={isClearingToken}
          isTesting={isTesting}
          onSaveConfig={handleSaveConfig}
          onSaveToken={handleSaveToken}
          onClearToken={handleClearToken}
          onTestConnection={handleTestConnection}
        />
        <WorldsCard
          worlds={cloud.worlds}
          isLoading={cloud.isLoading}
          isRefreshing={cloud.isRefreshingWorlds}
          canUpload={cloud.isReady}
          uploadingKey={cloud.uploadingKey}
          uploadProgress={cloud.uploadProgress}
          onRefresh={cloud.refreshWorlds}
          onUpload={handleUpload}
        />
      </div>

      <RemoteBackupsCard
        backups={cloud.backups}
        instances={instances}
        isRefreshing={cloud.isRefreshingBackups || cloud.isLoading}
        canManage={cloud.isReady}
        selectedInstanceId={selectedInstanceId}
        restoringPath={cloud.restoringPath}
        deletingPath={cloud.deletingPath}
        onSelectInstance={setSelectedInstanceId}
        onRefresh={cloud.refreshBackups}
        onRestore={handleRestore}
        onDelete={handleDelete}
      />
    </section>
  )
}
