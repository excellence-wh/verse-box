import { useLingui } from "@lingui/react/macro";
import { Shirt, Trash2, Upload } from "lucide-react";
import { Button, Field, Input, Select, useToast } from "puxel";
import { useEffect, useRef, useState } from "react";
import type { ChangeEvent } from "react";
import {
  profileErrorMessage,
  useProfiles,
  type ProfileSkin,
} from "@/features/profiles";
import "./skins-page.css";

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  const chunkSize = 0x8000;

  for (let index = 0; index < bytes.length; index += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(index, index + chunkSize));
  }

  return btoa(binary);
}

function SkinHead({
  dataUrl,
  size = 64,
}: {
  dataUrl?: string;
  size?: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return;

    context.clearRect(0, 0, size, size);
    if (!dataUrl) return;

    const image = new Image();
    image.onload = () => {
      context.imageSmoothingEnabled = false;
      context.clearRect(0, 0, size, size);
      context.drawImage(image, 8, 8, 8, 8, 0, 0, size, size);
      if (image.height >= 64) {
        context.drawImage(image, 40, 8, 8, 8, 0, 0, size, size);
      }
    };
    image.src = dataUrl;
  }, [dataUrl, size]);

  return <canvas ref={canvasRef} width={size} height={size} className="skin-head" />;
}

export function SkinSelectorPage() {
  const { t } = useLingui();
  const { toast } = useToast();
  const {
    activeProfile,
    saveProfileSkin,
    readProfileSkin,
    setActiveProfileSkin,
    deleteProfileSkin,
  } = useProfiles();
  const [skinData, setSkinData] = useState<Record<string, string>>({});
  const [file, setFile] = useState<File | null>(null);
  const [name, setName] = useState("");
  const [model, setModel] = useState<"classic" | "slim">("classic");
  const [isUploading, setIsUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!activeProfile) return;

    let cancelled = false;
    void (async () => {
      const entries = await Promise.all(
        activeProfile.skins.map(async (skin) => {
          try {
            return [skin.id, await readProfileSkin(activeProfile.id, skin.id)] as const;
          } catch {
            return null;
          }
        }),
      );

      if (!cancelled) {
        setSkinData(
          Object.fromEntries(entries.filter((entry) => entry !== null)),
        );
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [activeProfile, readProfileSkin]);

  if (!activeProfile) {
    return (
      <section className="skins-page">
        <p className="skins-note">{t`Create an offline profile first.`}</p>
      </section>
    );
  }

  const activeSkin =
    activeProfile.skins.find((skin) => skin.id === activeProfile.activeSkinId) ??
    activeProfile.skins[0] ??
    null;

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const selected = event.target.files?.[0] ?? null;
    setFile(selected);
    if (selected && !name) {
      setName(selected.name.replace(/\.png$/i, ""));
    }
  };

  const handleUpload = async () => {
    if (!file) {
      setError(t`Choose a PNG skin first.`);
      return;
    }

    setError(null);
    setIsUploading(true);

    try {
      const data = arrayBufferToBase64(await file.arrayBuffer());
      await saveProfileSkin(activeProfile.id, name, model, data);
      setFile(null);
      setName("");
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
      toast(t`Skin saved`, { variant: "success" });
    } catch (uploadError) {
      setError(profileErrorMessage(uploadError));
    } finally {
      setIsUploading(false);
    }
  };

  const handleUse = async (skin: ProfileSkin) => {
    setError(null);
    try {
      await setActiveProfileSkin(activeProfile.id, skin.id);
    } catch (selectError) {
      setError(profileErrorMessage(selectError));
    }
  };

  const handleDelete = async (skin: ProfileSkin) => {
    setError(null);
    try {
      await deleteProfileSkin(activeProfile.id, skin.id);
    } catch (deleteError) {
      setError(profileErrorMessage(deleteError));
    }
  };

  return (
    <section className="skins-page">
      <header className="skins-head">
        <span className="skins-icon" aria-hidden="true">
          <Shirt />
        </span>
        <div>
          <h1 className="skins-title">{t`Skin selector`}</h1>
          <p className="skins-description">
            {t`Manage skins for ${activeProfile.username}.`}
          </p>
        </div>
      </header>

      {error ? (
        <p className="skins-error" role="alert">
          {error}
        </p>
      ) : null}

      <div className="skins-grid">
        <section className="skins-card">
          <h2 className="skins-card-title">{t`Current skin`}</h2>
          <div className="skins-current">
            <SkinHead
              dataUrl={activeSkin ? skinData[activeSkin.id] : undefined}
              size={96}
            />
            <div>
              <strong>{activeSkin?.name ?? t`No custom skin`}</strong>
              <span>
                {activeSkin
                  ? activeSkin.model === "slim"
                    ? t`Slim`
                    : t`Classic`
                  : t`Default offline skin`}
              </span>
            </div>
          </div>
          <p className="skins-note">
            {t`Skins are stored locally for this offline profile. In-game rendering requires skin support on the instance.`}
          </p>
        </section>

        <section className="skins-card">
          <h2 className="skins-card-title">{t`Add a skin`}</h2>
          <div className="skins-upload">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png"
              className="skins-file-input"
              onChange={handleFileChange}
            />
            <Button
              type="button"
              variant="secondary"
              onClick={() => fileInputRef.current?.click()}
            >
              <Upload />
              {file ? file.name : t`Choose PNG`}
            </Button>
            <Field label={t`Skin name`}>
              {(fieldProps) => (
                <Input
                  {...fieldProps}
                  maxLength={32}
                  placeholder={t`My skin`}
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                />
              )}
            </Field>
            <Field label={t`Model`}>
              {(fieldProps) => (
                <Select
                  {...fieldProps}
                  value={model}
                  onChange={(event) =>
                    setModel(event.target.value as "classic" | "slim")
                  }
                >
                  <option value="classic">{t`Classic`}</option>
                  <option value="slim">{t`Slim`}</option>
                </Select>
              )}
            </Field>
            <Button
              type="button"
              variant="primary"
              disabled={isUploading || !file}
              onClick={() => void handleUpload()}
            >
              {isUploading ? t`Saving...` : t`Save skin`}
            </Button>
            <p className="skins-note">{t`PNG, 64x64 or 64x32.`}</p>
          </div>
        </section>
      </div>

      <section className="skins-list-section">
        <h2 className="skins-card-title">{t`Saved skins`}</h2>
        {activeProfile.skins.length === 0 ? (
          <p className="skins-note">{t`No skins yet. Upload a PNG above.`}</p>
        ) : (
          <ul className="skins-list">
            {activeProfile.skins.map((skin) => {
              const isActive = skin.id === activeProfile.activeSkinId;

              return (
                <li
                  key={skin.id}
                  className={`skins-item${isActive ? " skins-item--active" : ""}`}
                >
                  <SkinHead dataUrl={skinData[skin.id]} size={48} />
                  <div className="skins-item-info">
                    <strong>{skin.name}</strong>
                    <span>{skin.model === "slim" ? t`Slim` : t`Classic`}</span>
                  </div>
                  <div className="skins-item-actions">
                    {isActive ? (
                      <span className="skins-item-badge">{t`Selected`}</span>
                    ) : (
                      <Button size="sm" onClick={() => void handleUse(skin)}>
                        {t`Use`}
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="ghost"
                      icon
                      aria-label={t`Remove ${skin.name}`}
                      onClick={() => void handleDelete(skin)}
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
    </section>
  );
}
