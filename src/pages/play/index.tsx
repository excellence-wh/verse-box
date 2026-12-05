import { Trans, useLingui } from "@lingui/react/macro";
import { useNavigate } from "@tanstack/react-router";
import {
  Boxes,
  ChevronDown,
  ChevronRight,
  Compass,
  Download,
  Play,
  Plus,
  Search,
  Trash2,
  Upload,
} from "lucide-react";
import { Button, Dialog, Field, Input, Select, Spinner, useToast } from "puxel";
import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";
import {
  instanceErrorMessage,
  onGameExit,
  onGameLog,
  onInstallProgress,
  useMinecraftVersions,
  useInstances,
  type InstallProgress,
  type ModLoader,
} from "@/features/instances";
import { useProfiles } from "@/features/profiles";
import "./play-page.css";

type CreateStep = "choose" | "custom";

export function PlayPage() {
  const { t } = useLingui();
  const navigate = useNavigate();
  const { toast } = useToast();
  const { activeProfile } = useProfiles();
  const {
    instances,
    activeInstance,
    isLoading,
    createInstance,
    installInstance,
    launchInstance,
    removeInstance,
    setActiveInstance,
  } = useInstances();
  const [name, setName] = useState("");
  const [minecraftVersion, setMinecraftVersion] = useState("");
  const [loader, setLoader] = useState<ModLoader>("vanilla");
  const [error, setError] = useState<string | null>(null);
  const [isPending, setIsPending] = useState(false);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [createStep, setCreateStep] = useState<CreateStep>("choose");
  const [search, setSearch] = useState("");
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isInstalling, setIsInstalling] = useState(false);
  const [installProgress, setInstallProgress] = useState<InstallProgress | null>(null);
  const [isLaunching, setIsLaunching] = useState(false);
  const [isRunning, setIsRunning] = useState(false);
  const [logs, setLogs] = useState<string[]>([]);
  const activeInstanceId = activeInstance?.id;
  const {
    versions,
    isLoading: isLoadingVersions,
    error: versionsError,
    reload: reloadVersions,
  } = useMinecraftVersions();

  useEffect(() => {
    if (!minecraftVersion && versions.length > 0) {
      setMinecraftVersion(versions[0]);
    }
  }, [minecraftVersion, versions]);

  const loaderLabel = (value: ModLoader) => {
    switch (value) {
      case "vanilla":
        return t`Vanilla`;
      case "fabric":
        return "Fabric";
      case "forge":
        return "Forge";
      case "neoforge":
        return "NeoForge";
      case "quilt":
        return "Quilt";
    }
  };

  const openCreate = useCallback((step: CreateStep = "choose") => {
    setError(null);
    setCreateStep(step);
    setIsCreateOpen(true);
    setIsMenuOpen(false);
  }, []);

  const closeCreate = useCallback(() => {
    setIsCreateOpen(false);
    setCreateStep("choose");
    setSearch("");
    setError(null);
  }, []);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (isCreateOpen) return;
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.key.toLowerCase() !== "n") return;

      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }

      event.preventDefault();
      openCreate("choose");
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isCreateOpen, openCreate]);

  useEffect(() => {
    if (!activeInstanceId) return;

    const instanceId = activeInstanceId;
    let disposed = false;
    const unsubscribes: Array<() => void> = [];
    setLogs([]);
    setInstallProgress(null);
    setIsRunning(false);

    void (async () => {
      const unlistenProgress = await onInstallProgress((progress) => {
        if (progress.instanceId === instanceId) {
          setInstallProgress(progress);
        }
      });
      if (disposed) unlistenProgress();
      else unsubscribes.push(unlistenProgress);

      const unlistenLog = await onGameLog((log) => {
        if (log.instanceId !== instanceId) return;
        setLogs((current) => [
          ...current.slice(-199),
          `[${log.stream}] ${log.line}`,
        ]);
      });
      if (disposed) unlistenLog();
      else unsubscribes.push(unlistenLog);

      const unlistenExit = await onGameExit((exit) => {
        if (exit.instanceId !== instanceId) return;
        setIsRunning(false);
        setLogs((current) => [
          ...current.slice(-199),
          `[exit] ${exit.code ?? "unknown"}`,
        ]);
      });
      if (disposed) unlistenExit();
      else unsubscribes.push(unlistenExit);
    })();

    return () => {
      disposed = true;
      unsubscribes.forEach((unsubscribe) => unsubscribe());
    };
  }, [activeInstanceId]);

  const stageLabel = (stage: string) => {
    switch (stage) {
      case "resolve":
        return t`Resolving version...`;
      case "client":
        return t`Downloading client...`;
      case "java":
        return t`Downloading Java runtime...`;
      case "fabric":
        return t`Installing Fabric...`;
      case "libraries":
        return t`Downloading libraries...`;
      case "assets":
        return t`Downloading assets...`;
      case "done":
        return t`Finishing install...`;
      default:
        return stage;
    }
  };

  const progressPercent =
    installProgress && installProgress.total > 0
      ? Math.min(
          100,
          Math.round((installProgress.current / installProgress.total) * 100),
        )
      : 0;

  const handleInstall = async (instanceId: string) => {
    setError(null);
    setIsInstalling(true);
    setInstallProgress(null);

    try {
      await installInstance(instanceId);
    } catch (installError) {
      setError(instanceErrorMessage(installError));
    } finally {
      setIsInstalling(false);
    }
  };

  const handleLaunch = async (instanceId: string) => {
    setError(null);
    setIsLaunching(true);

    try {
      await launchInstance(instanceId);
      setIsRunning(true);
    } catch (launchError) {
      setError(instanceErrorMessage(launchError));
    } finally {
      setIsLaunching(false);
    }
  };

  const handleCreate = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setIsPending(true);

    try {
      const created = await createInstance({ name, minecraftVersion, loader });
      setName("");
      setMinecraftVersion(versions[0] ?? "");
      setLoader("vanilla");
      closeCreate();
      if (created) {
        void handleInstall(created.id);
      }
    } catch (createError) {
      setError(instanceErrorMessage(createError));
    } finally {
      setIsPending(false);
    }
  };

  const handleUse = async (instanceId: string) => {
    setError(null);
    try {
      await setActiveInstance(instanceId);
    } catch (selectError) {
      setError(instanceErrorMessage(selectError));
    }
  };

  const handleRemove = async (instanceId: string) => {
    setError(null);
    try {
      await removeInstance(instanceId);
    } catch (removeError) {
      setError(instanceErrorMessage(removeError));
    }
  };

  const handleSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    closeCreate();
    void navigate({ to: "/marketplace" });
  };

  const showComingSoon = () => {
    toast(t`Coming soon.`, { variant: "warning" });
  };

  const createDialog = (
    <Dialog
      className="play-create-dialog"
      open={isCreateOpen}
      onClose={closeCreate}
      title={createStep === "choose" ? t`Create instance` : t`Custom setup`}
    >
      {createStep === "choose" ? (
        <div className="play-create">
          <form className="play-create-search" onSubmit={handleSearch}>
            <Search aria-hidden="true" />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder={t`Search mods, modpacks, and more...`}
            />
          </form>

          <p className="play-create-or">{t`or`}</p>
          <h3 className="play-create-heading">{t`Choose instance type`}</h3>

          <div className="play-options">
            <button
              type="button"
              className="play-option"
              onClick={() => setCreateStep("custom")}
            >
              <span className="play-option-icon">
                <Boxes />
              </span>
              <span className="play-option-text">
                <strong>{t`Custom setup`}</strong>
                <span>{t`Start from scratch by picking a loader and game version.`}</span>
              </span>
              <ChevronRight aria-hidden="true" />
            </button>

            <button
              type="button"
              className="play-option"
              onClick={() => {
                closeCreate();
                void navigate({ to: "/marketplace" });
              }}
            >
              <span className="play-option-icon">
                <Compass />
              </span>
              <span className="play-option-text">
                <strong>{t`Start from a mod or modpack`}</strong>
                <span>{t`Choose a project and we'll use its latest version.`}</span>
              </span>
              <ChevronRight aria-hidden="true" />
            </button>

            <button type="button" className="play-option" onClick={showComingSoon}>
              <span className="play-option-icon">
                <Upload />
              </span>
              <span className="play-option-text">
                <strong>{t`Upload a modpack`}</strong>
                <span>{t`Install a modpack from an .mrpack file on your device.`}</span>
              </span>
              <span className="play-option-badge">{t`Coming soon`}</span>
            </button>

          </div>
        </div>
      ) : (
        <form
          className="play-form play-create-form"
          noValidate
          onSubmit={(event) => void handleCreate(event)}
        >
          <Field label={t`Instance name`}>
            {(fieldProps) => (
              <Input
                {...fieldProps}
                autoComplete="off"
                autoFocus
                maxLength={32}
                placeholder={t`My survival world`}
                value={name}
                onChange={(event) => setName(event.target.value)}
              />
            )}
          </Field>
          <Field
            label={t`Minecraft version`}
            hint={
              isLoadingVersions ? (
                <span className="play-inline-status">
                  <Spinner size="sm" />
                  {t`Loading versions...`}
                </span>
              ) : versionsError ? (
                versionsError
              ) : (
                t`Choose the version to install.`
              )
            }
          >
            {(fieldProps) => (
              <Select
                {...fieldProps}
                disabled={isLoadingVersions}
                value={minecraftVersion}
                onChange={(event) => setMinecraftVersion(event.target.value)}
              >
                <option value="" disabled>
                  {isLoadingVersions ? t`Loading versions...` : t`Select a version`}
                </option>
                {versions.map((version) => (
                  <option key={version} value={version}>
                    {version}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          {versionsError ? (
            <Button type="button" size="sm" variant="ghost" onClick={() => void reloadVersions()}>
              {t`Retry`}
            </Button>
          ) : null}
          <Field label={t`Loader`}>
            {(fieldProps) => (
              <Select
                {...fieldProps}
                value={loader}
                onChange={(event) => setLoader(event.target.value as ModLoader)}
              >
                <option value="vanilla">{t`Vanilla`}</option>
                <option value="fabric">Fabric</option>
                <option value="forge" disabled>
                  {t`Forge (coming soon)`}
                </option>
                <option value="neoforge" disabled>
                  {t`NeoForge (coming soon)`}
                </option>
                <option value="quilt" disabled>
                  {t`Quilt (coming soon)`}
                </option>
              </Select>
            )}
          </Field>

          {error ? (
            <p className="play-error" role="alert">
              {error}
            </p>
          ) : null}

          <div className="play-create-actions">
            <Button
              type="button"
              variant="ghost"
              onClick={() => setCreateStep("choose")}
            >
              {t`Back`}
            </Button>
            <Button
              type="submit"
              variant="primary"
              disabled={
                isPending ||
                name.trim().length === 0 ||
                minecraftVersion.trim().length === 0
              }
            >
              {isPending ? t`Creating...` : t`Create instance`}
            </Button>
          </div>
        </form>
      )}
    </Dialog>
  );

  if (isLoading) {
    return (
      <section className="play-empty">
        <p className="play-note">{t`Loading instances...`}</p>
      </section>
    );
  }

  if (instances.length === 0) {
    return (
      <>
        <section className="play-empty">
          <span className="play-empty-logo" aria-hidden="true">
            <Boxes />
          </span>
          <h1 className="play-empty-title">{t`Welcome to Verse Box`}</h1>
          <p className="play-empty-subtitle">{t`Ready to start playing?`}</p>

          <div className="play-split">
            <Button
              variant="primary"
              className="play-split-main"
              onClick={() => openCreate("choose")}
            >
              <Plus />
              {t`Create an instance`}
            </Button>
            <Button
              variant="primary"
              className="play-split-toggle"
              aria-label={t`More create options`}
              aria-expanded={isMenuOpen}
              onClick={() => setIsMenuOpen((value) => !value)}
            >
              <ChevronDown />
            </Button>

            {isMenuOpen ? (
              <>
                <button
                  type="button"
                  className="play-split-backdrop"
                  aria-label={t`Close menu`}
                  onClick={() => setIsMenuOpen(false)}
                />
                <div className="play-split-menu" role="menu">
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => openCreate("custom")}
                  >
                    {t`Custom setup`}
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setIsMenuOpen(false);
                      void navigate({ to: "/marketplace" });
                    }}
                  >
                    {t`Browse marketplace`}
                  </button>
                </div>
              </>
            ) : null}
          </div>

          <p className="play-shortcut">
            <Trans>
              Press <kbd>N</kbd> to quick create an instance
            </Trans>
          </p>

          <div className="play-import">
            <p className="play-import-prompt">{t`Looking for modpacks?`}</p>
            <Button
              variant="secondary"
              onClick={() => void navigate({ to: "/marketplace" })}
            >
              <Compass />
              {t`Browse marketplace`}
            </Button>
          </div>
        </section>
        {createDialog}
      </>
    );
  }

  return (
    <>
      <section className="play-page">
        <header className="play-head">
          <span className="play-icon" aria-hidden="true">
            <Play />
          </span>
          <div>
            <h1 className="play-title">{t`Play`}</h1>
            <p className="play-description">
              {t`Manage your Minecraft instances and launch them offline.`}
            </p>
          </div>
        </header>

        {error ? (
          <p className="play-error" role="alert">
            {error}
          </p>
        ) : null}

        <div className="play-grid">
          <section className="play-card">
            <div className="play-card-head">
              <h2 className="play-card-title">{t`Game instances`}</h2>
              <Button size="sm" variant="primary" onClick={() => openCreate("choose")}>
                <Plus />
                {t`Create instance`}
              </Button>
            </div>

            <ul className="play-instance-list">
              {instances.map((instance) => {
                const isActive = instance.id === activeInstance?.id;

                return (
                  <li
                    key={instance.id}
                    className={`play-instance${isActive ? " play-instance--active" : ""}`}
                  >
                    <div className="play-instance-info">
                      <span className="play-instance-name">{instance.name}</span>
                      <span className="play-instance-meta">
                        {instance.minecraftVersion} · {loaderLabel(instance.loader)} ·{" "}
                        {instance.installed ? t`Installed` : t`Not installed`}
                      </span>
                    </div>
                    <div className="play-instance-actions">
                      {isActive ? (
                        <span className="play-instance-badge">{t`Selected`}</span>
                      ) : (
                        <Button size="sm" onClick={() => void handleUse(instance.id)}>
                          {t`Use`}
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="ghost"
                        icon
                        aria-label={t`Remove ${instance.name}`}
                        onClick={() => void handleRemove(instance.id)}
                      >
                        <Trash2 />
                      </Button>
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>

          <section className="play-card">
            <h2 className="play-card-title">{t`Launch`}</h2>

            {activeInstance ? (
              <>
                <div className="play-active">
                  <span className="play-active-name">{activeInstance.name}</span>
                  <span className="play-active-meta">
                    {activeInstance.minecraftVersion} · {loaderLabel(activeInstance.loader)}
                  </span>
                  {activeProfile ? (
                    <span className="play-active-profile">
                      {t`Profile: ${activeProfile.username}`}
                    </span>
                  ) : null}
                </div>

                {!activeInstance.installed ? (
                  <>
                    {installProgress ? (
                      <>
                        <div className="play-progress-head">
                          <span>{stageLabel(installProgress.stage)}</span>
                          <span>
                            {installProgress.current}/{installProgress.total}
                          </span>
                        </div>
                        <div className="play-progress">
                          <span style={{ width: `${progressPercent}%` }} />
                        </div>
                        {installProgress.message ? (
                          <p className="play-note">{installProgress.message}</p>
                        ) : null}
                      </>
                    ) : null}
                    <Button
                      className="play-launch"
                      variant="primary"
                      disabled={isInstalling}
                      onClick={() => void handleInstall(activeInstance.id)}
                    >
                      {isInstalling ? <Spinner size="sm" /> : <Download />}
                      {isInstalling ? t`Installing...` : t`Install game files`}
                    </Button>
                    <p className="play-note">
                      {t`Downloads Minecraft files from Mojang and verifies them.`}
                    </p>
                  </>
                ) : (
                  <>
                    <Button
                      className="play-launch"
                      variant="primary"
                      disabled={isRunning || isLaunching}
                      onClick={() => void handleLaunch(activeInstance.id)}
                    >
                      {isRunning ? (
                        t`Running`
                      ) : isLaunching ? (
                        <>
                          <Spinner size="sm" />
                          {t`Launching...`}
                        </>
                      ) : (
                        t`Play offline`
                      )}
                    </Button>
                    <p className="play-note">
                      {t`Requires a compatible Java runtime.`}
                    </p>
                  </>
                )}

                {logs.length > 0 ? (
                  <pre className="play-logs">{logs.join("\n")}</pre>
                ) : null}
              </>
            ) : (
              <p className="play-note">
                {t`Create or select an instance to continue.`}
              </p>
            )}
          </section>
        </div>
      </section>
      {createDialog}
    </>
  );
}
