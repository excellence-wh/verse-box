import { useLingui } from '@lingui/react/macro'
import { RefreshCw, UploadCloud } from 'lucide-react'
import { Button } from 'puxel'
import type { CloudProgress, LocalWorld } from '../types'
import { formatBytes, formatTimestamp } from '../utils'
import './worlds-card.css'

interface WorldsCardProps {
  worlds: LocalWorld[]
  isLoading: boolean
  isRefreshing: boolean
  canUpload: boolean
  uploadingKey: string | null
  uploadProgress: CloudProgress | null
  onRefresh: () => Promise<void>
  onUpload: (instanceId: string, worldName: string) => Promise<unknown>
}

export function WorldsCard({
  worlds,
  isLoading,
  isRefreshing,
  canUpload,
  uploadingKey,
  uploadProgress,
  onRefresh,
  onUpload,
}: WorldsCardProps) {
  const { t } = useLingui()

  const phaseLabel = (phase: string) => {
    switch (phase) {
      case 'zip':
        return t`Compressing...`
      case 'upload':
        return t`Uploading...`
      case 'done':
        return t`Done`
      default:
        return phase
    }
  }

  return (
    <section className="cloud-worlds-card">
      <div className="cloud-card-head">
        <div>
          <h2 className="cloud-card-title">{t`Local worlds`}</h2>
          <p className="cloud-note">{t`Worlds are read from each instance's saves folder.`}</p>
          <p className="cloud-note">
            {t`Backups must be under 95 MB because GitHub limits files uploaded through the Contents API.`}
          </p>
        </div>
        <Button
          size="sm"
          variant="ghost"
          icon
          aria-label={t`Refresh worlds`}
          disabled={isRefreshing}
          onClick={() => void onRefresh()}
        >
          <RefreshCw />
        </Button>
      </div>

      {!canUpload ? (
        <p className="cloud-note">
          {t`Save a GitHub repository and access token to enable uploads.`}
        </p>
      ) : null}

      {isLoading ? (
        <p className="cloud-note">{t`Loading worlds...`}</p>
      ) : worlds.length === 0 ? (
        <p className="cloud-note">
          {t`No worlds found. Launch a world once so Minecraft creates its saves folder.`}
        </p>
      ) : (
        <ul className="cloud-world-list">
          {worlds.map((world) => {
            const key = `${world.instanceId}:${world.name}`
            const isUploading = uploadingKey === key
            const progress =
              isUploading &&
              uploadProgress?.instanceId === world.instanceId &&
              uploadProgress.worldName === world.name
                ? uploadProgress
                : null

            return (
              <li key={key} className="cloud-world">
                <div className="cloud-world-info">
                  <span className="cloud-world-instance">{world.instanceName}</span>
                  <span className="cloud-world-name">{world.name}</span>
                  <span className="cloud-world-meta">
                    {formatBytes(world.sizeBytes)}
                    {world.modifiedAt ? ` · ${formatTimestamp(world.modifiedAt)}` : null}
                  </span>
                  {progress ? (
                    <span className="cloud-world-progress" role="status">
                      {phaseLabel(progress.phase)}
                    </span>
                  ) : null}
                </div>
                <Button
                  size="sm"
                  variant="primary"
                  disabled={!canUpload || Boolean(uploadingKey)}
                  onClick={() => void onUpload(world.instanceId, world.name)}
                >
                  <UploadCloud />
                  {isUploading ? t`Uploading...` : t`Upload`}
                </Button>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
