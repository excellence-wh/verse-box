import { useLingui } from "@lingui/react/macro";
import { useNavigate } from "@tanstack/react-router";
import { Check, Play, UserRound } from "lucide-react";
import { Button, Field, Input } from "puxel";
import { useState } from "react";
import type { FormEvent } from "react";
import { profileErrorMessage, useProfiles } from "@/features/profiles";
import "./welcome-page.css";

export function WelcomePage() {
  const { t } = useLingui();
  const navigate = useNavigate();
  const { activeProfile, addOfflineProfile } = useProfiles();
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [username, setUsername] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isPending, setIsPending] = useState(false);

  const handleCreate = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setIsPending(true);

    try {
      await addOfflineProfile(username);
      setStep(3);
    } catch (createError) {
      setError(profileErrorMessage(createError));
    } finally {
      setIsPending(false);
    }
  };

  const handleStart = () => {
    void navigate({ to: "/play" });
  };

  return (
    <section className="welcome-page">
      <div className="welcome-card">
        <span className="welcome-step">{t`Step ${step} of 3`}</span>

        {step === 1 ? (
          <>
            <span className="welcome-icon" aria-hidden="true">
              <Play />
            </span>
            <h1 className="welcome-title">{t`Welcome to Verse Box`}</h1>
            <p className="welcome-description">
              {t`Verse Box plays Minecraft offline with a local profile. No Microsoft account or password is required.`}
            </p>
            <ul className="welcome-list">
              <li>{t`Your username is used to generate the offline UUID.`}</li>
              <li>{t`Profiles are stored on this device only.`}</li>
              <li>{t`You can add or switch profiles later from the Play page.`}</li>
            </ul>
            <Button variant="primary" onClick={() => setStep(2)}>
              {t`Set up offline profile`}
            </Button>
          </>
        ) : null}

        {step === 2 ? (
          <>
            <span className="welcome-icon" aria-hidden="true">
              <UserRound />
            </span>
            <h1 className="welcome-title">{t`Create your profile`}</h1>
            <p className="welcome-description">
              {t`Pick the username you want to use in offline Minecraft.`}
            </p>
            <form
              className="welcome-form"
              noValidate
              onSubmit={(event) => void handleCreate(event)}
            >
              <Field
                label={t`Username`}
                hint={t`3-16 characters, letters, numbers or underscores.`}
              >
                {(fieldProps) => (
                  <Input
                    {...fieldProps}
                    autoComplete="off"
                    autoFocus
                    maxLength={16}
                    placeholder="Steve"
                    spellCheck={false}
                    value={username}
                    onChange={(event) => setUsername(event.target.value)}
                  />
                )}
              </Field>
              {error ? (
                <p className="welcome-error" role="alert">
                  {error}
                </p>
              ) : null}
              <div className="welcome-actions">
                <Button variant="ghost" onClick={() => setStep(1)}>
                  {t`Back`}
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  disabled={isPending || username.trim().length === 0}
                >
                  {isPending ? t`Creating...` : t`Create profile`}
                </Button>
              </div>
            </form>
          </>
        ) : null}

        {step === 3 ? (
          <>
            <span className="welcome-icon welcome-icon--done" aria-hidden="true">
              <Check />
            </span>
            <h1 className="welcome-title">{t`You're ready to play`}</h1>
            <p className="welcome-description">
              {t`Offline profile ${activeProfile?.username ?? username.trim()} has been created.`}
            </p>
            <div className="welcome-profile">
              <span className="welcome-profile-name">
                {activeProfile?.username ?? username.trim()}
              </span>
              <span className="welcome-profile-uuid">{activeProfile?.uuid}</span>
            </div>
            <Button variant="primary" onClick={handleStart}>
              {t`Start playing`}
            </Button>
          </>
        ) : null}
      </div>
    </section>
  );
}
