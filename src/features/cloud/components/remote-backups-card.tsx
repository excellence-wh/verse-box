import { useLingui } from '@lingui/react/macro'
import { Download, RefreshCw, Trash2 } from 'lucide-react'
import { Button, Select } from 'puxel'
import type { GameInstance } from '@/features/instances'
import type { RemoteBackup } from '../types'
import { formatBytes, formatTimestamp, parseBackupName } from '../utils'
import './remote-backups-card.css'

interface RemoteBackupsCardProps {
  backups: RemoteBackup[]
  instances: GameInstance[]
  isRefreshing: boolean
  canManage: boolean
  selectedInstanceId: string
  restoringPath: string | null
  deletingPath: string | null
  onSelectInstance: (instanceId: string) => void
  onRefresh: () => Promise<void>
  onRestore: (instanceId: string, remotePath: string) => Promise<unknown>
  onDelete: (remotePath: string) => Promise<unknown>
}

export function RemoteBackupsCard({
  backups,
  instances,
  isRefreshing,
  canManage,
  selectedInstanceId,
  restoringPath,
  deletingPath,
  onSelectInstance,
  onRefresh,
  onRestore,
  onDelete,
}: RemoteBackupsCardProps) {
  const { t } = useLingui()

  const handleDelete = (remotePath: string) => {
    if (window.confirm(t`Delete this backup from GitHub?`)) {
      void onDelete(remotePath)
    }
  }

  return (
    <section className="cloud-backups-card">
      <div className="cloud-card-head">
        <div>
          <h2 className="cloud-card-title">{t`GitHub backups`}</h2>
          <p className="cloud-note">
            {t`Restore a backup by extracting it into the selected instance.`}
          </p>
        </div>
        <Button
          size="sm"
          variant="ghost"
          icon
          aria-label={t`Refresh backups`}
          disabled={isRefreshing || !canManage}
          onClick={() => void onRefresh()}
        >
          <RefreshCw />
        </Button>
      </div>

      <div className="cloud-restore-target">
        <span className="cloud-restore-label">{t`Restore to`}</span>
        <Select
          disabled={instances.length === 0}
          value={selectedInstanceId}
          onChange={(event) => onSelectInstance(event.target.value)}
        >
          {instances.length === 0 ? <option value="">{t`No instances available`}</option> : null}
          {instances.map((instance) => (
            <option key={instance.id} value={instance.id}>
              {instance.name}
            </option>
          ))}
        </Select>
      </div>

      {!canManage ? (
        <p className="cloud-note">
          {t`Save a GitHub repository and access token to load backups.`}
        </p>
      ) : isRefreshing ? (
        <p className="cloud-note">{t`Loading backups...`}</p>
      ) : backups.length === 0 ? (
        <p className="cloud-note">{t`No backups yet. Upload a world to create the first one.`}</p>
      ) : (
        <ul className="cloud-backup-list">
          {backups.map((backup) => {
            const parsed = parseBackupName(backup.name)
            const isRestoring = restoringPath === backup.path
            const isDeleting = deletingPath === backup.path
            const isBusy = Boolean(restoringPath || deletingPath)

            return (
              <li key={backup.path} className="cloud-backup">
                <div className="cloud-backup-info">
                  <span className="cloud-backup-name">{parsed.label}</span>
                  <span className="cloud-backup-meta">
                    {formatBytes(backup.sizeBytes)}
                    {parsed.uploadedAt ? ` · ${formatTimestamp(parsed.uploadedAt)}` : null}
                  </span>
                  <span className="cloud-backup-path">{backup.path}</span>
                </div>
                <div className="cloud-backup-actions">
                  <Button
                    size="sm"
                    variant="primary"
                    disabled={!selectedInstanceId || isBusy}
                    onClick={() => void onRestore(selectedInstanceId, backup.path)}
                  >
                    <Download />
                    {isRestoring ? t`Restoring...` : t`Restore`}
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    icon
                    aria-label={isDeleting ? t`Deleting backup` : t`Delete backup ${parsed.label}`}
                    disabled={isBusy}
                    onClick={() => handleDelete(backup.path)}
                  >
                    <Trash2 />
                  </Button>
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
