import { useLingui } from "@lingui/react/macro";
import { Settings as SettingsIcon, Trash2 } from "lucide-react";
import { Button, Field, Input } from "puxel";
import { useState } from "react";
import type { FormEvent } from "react";
import { profileErrorMessage, useProfiles } from "@/features/profiles";
import "./settings-page.css";

export function SettingsPage() {
  const { t } = useLingui();
  const {
    profiles,
    activeProfile,
    isLoading,
    addOfflineProfile,
    removeProfile,
    setActiveProfile,
  } = useProfiles();
  const [username, setUsername] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isPending, setIsPending] = useState(false);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setIsPending(true);

    try {
      await addOfflineProfile(username);
      setUsername("");
    } catch (createError) {
      setError(profileErrorMessage(createError));
    } finally {
      setIsPending(false);
    }
  };

  const handleUse = async (profileId: string) => {
    setError(null);
    try {
      await setActiveProfile(profileId);
    } catch (selectError) {
      setError(profileErrorMessage(selectError));
    }
  };

  const handleRemove = async (profileId: string) => {
    setError(null);
    try {
      await removeProfile(profileId);
    } catch (removeError) {
      setError(profileErrorMessage(removeError));
    }
  };

  return (
    <section className="settings-page">
      <header className="settings-head">
        <span className="settings-icon" aria-hidden="true">
          <SettingsIcon />
        </span>
        <div>
          <h1 className="settings-title">{t`Settings`}</h1>
          <p className="settings-description">
            {t`Manage offline profiles and launcher preferences.`}
          </p>
        </div>
      </header>

      {error ? (
        <p className="settings-error" role="alert">
          {error}
        </p>
      ) : null}

      <div className="settings-grid">
        <section className="settings-card">
          <h2 className="settings-card-title">{t`Offline profiles`}</h2>

          <form
            className="settings-form"
            noValidate
            onSubmit={(event) => void handleSubmit(event)}
          >
            <Field
              label={t`Username`}
              hint={t`3-16 characters, letters, numbers or underscores.`}
            >
              {(fieldProps) => (
                <Input
                  {...fieldProps}
                  autoComplete="off"
                  maxLength={16}
                  placeholder="Steve"
                  spellCheck={false}
                  value={username}
                  onChange={(event) => setUsername(event.target.value)}
                />
              )}
            </Field>
            <Button
              type="submit"
              variant="primary"
              disabled={isPending || username.trim().length === 0}
            >
              {isPending ? t`Saving...` : t`Save profile`}
            </Button>
          </form>

          {isLoading ? (
            <p className="settings-note">{t`Loading profiles...`}</p>
          ) : profiles.length === 0 ? (
            <p className="settings-note">{t`No offline profiles yet.`}</p>
          ) : (
            <ul className="settings-profile-list">
              {profiles.map((profile) => {
                const isActive = profile.id === activeProfile?.id;

                return (
                  <li
                    key={profile.id}
                    className={`settings-profile${isActive ? " settings-profile--active" : ""}`}
                  >
                    <div className="settings-profile-info">
                      <span className="settings-profile-name">{profile.username}</span>
                      <span className="settings-profile-uuid">{profile.uuid}</span>
                    </div>
                    <div className="settings-profile-actions">
                      {isActive ? (
                        <span className="settings-profile-badge">{t`Selected`}</span>
                      ) : (
                        <Button size="sm" onClick={() => void handleUse(profile.id)}>
                          {t`Use`}
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="ghost"
                        icon
                        aria-label={t`Remove ${profile.username}`}
                        onClick={() => void handleRemove(profile.id)}
                      >
                        <Trash2 />
                      </Button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className="settings-card">
          <h2 className="settings-card-title">{t`Launcher`}</h2>
          <p className="settings-note">
            {t`Language can be switched from the title bar. More launcher settings will live here.`}
          </p>
        </section>
      </div>
    </section>
  );
}
