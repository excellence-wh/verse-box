import { useLingui } from '@lingui/react/macro'
import { CheckCircle2, KeyRound, PlugZap, Save, Trash2 } from 'lucide-react'
import { Button, Field, Input } from 'puxel'
import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import type { CloudConfig, CloudSettings, GithubConnection } from '../types'
import './github-settings-card.css'

interface GithubSettingsCardProps {
  settings: CloudSettings | null
  connection: GithubConnection | null
  isSavingConfig: boolean
  isSavingToken: boolean
  isClearingToken: boolean
  isTesting: boolean
  onSaveConfig: (config: CloudConfig) => Promise<CloudSettings | null>
  onSaveToken: (token: string) => Promise<CloudSettings | null>
  onClearToken: () => Promise<CloudSettings | null>
  onTestConnection: () => Promise<GithubConnection | null>
}

export function GithubSettingsCard({
  settings,
  connection,
  isSavingConfig,
  isSavingToken,
  isClearingToken,
  isTesting,
  onSaveConfig,
  onSaveToken,
  onClearToken,
  onTestConnection,
}: GithubSettingsCardProps) {
  const { t } = useLingui()
  const [owner, setOwner] = useState('')
  const [repo, setRepo] = useState('')
  const [branch, setBranch] = useState('main')
  const [path, setPath] = useState('verse-box-worlds')
  const [token, setToken] = useState('')

  useEffect(() => {
    if (!settings) return

    setOwner(settings.config.owner)
    setRepo(settings.config.repo)
    setBranch(settings.config.branch)
    setPath(settings.config.path)
  }, [settings])

  const configDirty =
    !settings ||
    owner.trim() !== settings.config.owner ||
    repo.trim() !== settings.config.repo ||
    branch.trim() !== settings.config.branch ||
    path.trim() !== settings.config.path
  const canTest = Boolean(
    settings?.tokenConfigured &&
    settings.config.owner.trim() &&
    settings.config.repo.trim() &&
    !configDirty
  )

  const handleSaveConfig = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    void onSaveConfig({ owner, repo, branch, path })
  }

  const handleSaveToken = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const next = await onSaveToken(token)
    if (next) {
      setToken('')
    }
  }

  return (
    <section className="cloud-settings-card">
      <div className="cloud-card-head">
        <div>
          <h2 className="cloud-card-title">{t`GitHub repository`}</h2>
          <p className="cloud-note">
            {t`Worlds are uploaded as zip backups through the GitHub Contents API.`}
          </p>
        </div>
        <KeyRound aria-hidden="true" />
      </div>

      <form className="cloud-form" noValidate onSubmit={(event) => void handleSaveConfig(event)}>
        <div className="cloud-form-grid">
          <Field label={t`Owner`} hint={t`GitHub user or organization.`}>
            {(fieldProps) => (
              <Input
                {...fieldProps}
                autoComplete="off"
                placeholder="octocat"
                spellCheck={false}
                value={owner}
                onChange={(event) => setOwner(event.target.value)}
              />
            )}
          </Field>
          <Field label={t`Repository`} hint={t`Repository that stores world backups.`}>
            {(fieldProps) => (
              <Input
                {...fieldProps}
                autoComplete="off"
                placeholder="minecraft-worlds"
                spellCheck={false}
                value={repo}
                onChange={(event) => setRepo(event.target.value)}
              />
            )}
          </Field>
          <Field label={t`Branch`} hint={t`Branch that receives the backup commits.`}>
            {(fieldProps) => (
              <Input
                {...fieldProps}
                autoComplete="off"
                placeholder="main"
                spellCheck={false}
                value={branch}
                onChange={(event) => setBranch(event.target.value)}
              />
            )}
          </Field>
          <Field label={t`Folder`} hint={t`Folder inside the repository for backups.`}>
            {(fieldProps) => (
              <Input
                {...fieldProps}
                autoComplete="off"
                placeholder="verse-box-worlds"
                spellCheck={false}
                value={path}
                onChange={(event) => setPath(event.target.value)}
              />
            )}
          </Field>
        </div>

        <div className="cloud-actions">
          <Button
            type="submit"
            variant="primary"
            disabled={isSavingConfig || !owner.trim() || !repo.trim()}
          >
            <Save />
            {isSavingConfig ? t`Saving...` : t`Save repository`}
          </Button>
          <Button
            type="button"
            variant="ghost"
            disabled={!canTest || isTesting}
            onClick={() => void onTestConnection()}
          >
            <PlugZap />
            {isTesting ? t`Testing...` : t`Test connection`}
          </Button>
        </div>
      </form>

      {connection ? (
        <p className="cloud-connection" role="status">
          <CheckCircle2 aria-hidden="true" />
          {t`Connected as ${connection.login} to ${connection.owner}/${connection.repo} on ${connection.branch}.`}
        </p>
      ) : null}

      <div className="cloud-token">
        <h3 className="cloud-subtitle">{t`Access token`}</h3>
        <p className="cloud-note">
          {t`Use a fine-grained token with Contents read and write access. The token is stored in the system keychain, not in app data.`}
        </p>
        <form
          className="cloud-token-form"
          noValidate
          onSubmit={(event) => void handleSaveToken(event)}
        >
          <Field label={t`Personal access token`}>
            {(fieldProps) => (
              <Input
                {...fieldProps}
                autoComplete="off"
                placeholder={
                  settings?.tokenConfigured
                    ? t`Enter a new token to replace the saved one`
                    : 'ghp_...'
                }
                spellCheck={false}
                type="password"
                value={token}
                onChange={(event) => setToken(event.target.value)}
              />
            )}
          </Field>
          <div className="cloud-actions">
            <Button
              type="submit"
              variant="secondary"
              disabled={isSavingToken || token.trim().length === 0}
            >
              <KeyRound />
              {isSavingToken ? t`Saving token...` : t`Save token`}
            </Button>
            <Button
              type="button"
              variant="ghost"
              disabled={!settings?.tokenConfigured || isClearingToken}
              onClick={() => void onClearToken()}
            >
              <Trash2 />
              {isClearingToken ? t`Removing...` : t`Remove token`}
            </Button>
          </div>
        </form>
        <p
          className={`cloud-token-status${settings?.tokenConfigured ? ' cloud-token-status--ready' : ''}`}
        >
          {settings?.tokenConfigured
            ? t`Token saved in the system keychain.`
            : t`No token saved yet.`}
        </p>
      </div>
    </section>
  )
}
