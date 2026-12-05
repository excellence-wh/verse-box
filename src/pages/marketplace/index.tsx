import { useLingui } from "@lingui/react/macro";
import {
  Check,
  Download,
  Layers,
  Package,
  Search,
} from "lucide-react";
import { Button, Dialog, Input, Spinner, useToast } from "puxel";
import { useCallback, useEffect, useRef, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import { useInstances } from "@/features/instances";
import {
  getMarketplaceVersions,
  installMarketplaceVersion,
  marketplaceErrorMessage,
  searchMarketplace,
  type MarketplaceProject,
  type MarketplaceType,
  type MarketplaceVersion,
} from "@/features/marketplace";
import "./marketplace-page.css";

const PAGE_SIZE = 20;

type IconStatus = "loading" | "loaded" | "error";

function ProjectIcon({
  src,
  fallback,
}: {
  src: string | null;
  fallback: ReactNode;
}) {
  const { t } = useLingui();
  const [status, setStatus] = useState<IconStatus>(src ? "loading" : "error");

  if (!src || status === "error") {
    return <>{fallback}</>;
  }

  return (
    <span className="marketplace-icon-view">
      <img
        src={src}
        alt=""
        loading="lazy"
        className={
          status === "loading"
            ? "marketplace-icon-image marketplace-icon-image--pending"
            : "marketplace-icon-image"
        }
        onLoad={() => setStatus("loaded")}
        onError={() => setStatus("error")}
      />
      {status === "loading" ? (
        <Spinner
          className="marketplace-icon-spinner"
          size="sm"
          label={t`Loading icon...`}
        />
      ) : null}
    </span>
  );
}

export function MarketplacePage() {
  const { t, i18n } = useLingui();
  const { toast } = useToast();
  const { activeInstance, refresh } = useInstances();
  const [projectType, setProjectType] = useState<MarketplaceType>("mod");
  const [query, setQuery] = useState("");
  const [submittedQuery, setSubmittedQuery] = useState("");
  const [projects, setProjects] = useState<MarketplaceProject[]>([]);
  const [totalHits, setTotalHits] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<MarketplaceProject | null>(null);
  const [versions, setVersions] = useState<MarketplaceVersion[]>([]);
  const [versionsLoading, setVersionsLoading] = useState(false);
  const [versionsError, setVersionsError] = useState<string | null>(null);
  const [installingVersionId, setInstallingVersionId] = useState<string | null>(null);
  const requestRef = useRef(0);

  const numberFormat = new Intl.NumberFormat(i18n.locale, {
    notation: "compact",
  });

  const typeOptions: Array<{ value: MarketplaceType; label: string }> = [
    { value: "mod", label: t`Mods` },
    { value: "resourcepack", label: t`Resource packs` },
    { value: "shader", label: t`Shaders` },
    { value: "modpack", label: t`Modpacks` },
  ];

  const loaderForProject = useCallback(
    (type: MarketplaceType) => {
      if (type === "resourcepack") return "minecraft";
      if (type === "mod") {
        return activeInstance && activeInstance.loader !== "vanilla"
          ? activeInstance.loader
          : "fabric";
      }
      return null;
    },
    [activeInstance],
  );

  const loadProjects = useCallback(
    async (offset: number, append: boolean) => {
      const requestId = ++requestRef.current;
      if (append) {
        setIsLoadingMore(true);
      } else {
        setIsLoading(true);
      }
      setError(null);

      try {
        const result = await searchMarketplace({
          query: submittedQuery,
          projectType,
          index: submittedQuery ? "relevance" : "downloads",
          limit: PAGE_SIZE,
          offset,
        });
        if (requestRef.current !== requestId) return;

        setProjects((current) =>
          append ? [...current, ...result.hits] : result.hits,
        );
        setTotalHits(result.total_hits);
      } catch (loadError) {
        if (requestRef.current === requestId) {
          setError(marketplaceErrorMessage(loadError));
        }
      } finally {
        if (requestRef.current === requestId) {
          setIsLoading(false);
          setIsLoadingMore(false);
        }
      }
    },
    [projectType, submittedQuery],
  );

  useEffect(() => {
    void loadProjects(0, false);
  }, [loadProjects]);

  useEffect(() => {
    if (!selected) return;

    let cancelled = false;
    setVersions([]);
    setVersionsError(null);
    setVersionsLoading(true);

    void (async () => {
      try {
        const list = await getMarketplaceVersions(
          selected.project_id,
          activeInstance?.minecraftVersion,
          loaderForProject(selected.project_type),
        );
        if (!cancelled) {
          setVersions(list);
        }
      } catch (loadError) {
        if (!cancelled) {
          setVersionsError(marketplaceErrorMessage(loadError));
        }
      } finally {
        if (!cancelled) {
          setVersionsLoading(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [selected, activeInstance?.minecraftVersion, loaderForProject]);

  const handleSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmittedQuery(query.trim());
  };

  const handleTypeChange = (value: MarketplaceType) => {
    if (value === projectType) return;
    requestRef.current += 1;
    setProjectType(value);
    setProjects([]);
    setTotalHits(0);
    setIsLoading(true);
  };

  const installBlockedReason = (() => {
    if (!selected) return null;
    if (!activeInstance) return t`Create an instance first.`;
    if (selected.project_type === "mod" && activeInstance.loader !== "fabric") {
      return t`Mods require a Fabric instance.`;
    }
    if (selected.project_type === "shader") {
      return t`Shader installation is coming soon.`;
    }
    if (selected.project_type === "modpack") {
      return t`Modpack installation is coming soon.`;
    }
    return null;
  })();

  const handleInstall = async (version: MarketplaceVersion) => {
    if (!selected || !activeInstance) return;
    setInstallingVersionId(version.id);
    setVersionsError(null);

    try {
      await installMarketplaceVersion(
        activeInstance.id,
        version.id,
        selected.project_type,
      );
      await refresh();
      toast(t`Installed ${selected.title}`, { variant: "success" });
    } catch (installError) {
      setVersionsError(marketplaceErrorMessage(installError));
    } finally {
      setInstallingVersionId(null);
    }
  };

  return (
    <section className="marketplace-page">
      <div className="marketplace-toolbar">
        <form className="marketplace-search" onSubmit={handleSearch}>
          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t`Search Modrinth...`}
          />
          <Button
            type="submit"
            variant="primary"
            icon
            aria-label={t`Search`}
          >
            <Search />
          </Button>
        </form>

        <div className="marketplace-tabs" role="tablist">
          {typeOptions.map((option) => (
            <button
              key={option.value}
              type="button"
              role="tab"
              aria-selected={projectType === option.value}
              className={`marketplace-tab${projectType === option.value ? " marketplace-tab--active" : ""}`}
              onClick={() => handleTypeChange(option.value)}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>

      {error ? (
        <p className="marketplace-error" role="alert">
          {error}
        </p>
      ) : null}

      {isLoading ? (
        <p className="marketplace-status">
          <Spinner size="sm" />
          {t`Loading projects...`}
        </p>
      ) : null}

      {!isLoading && projects.length === 0 ? (
        <p className="marketplace-note">{t`No projects found.`}</p>
      ) : null}

      {projects.length > 0 ? (
        <div className="marketplace-grid">
          {projects.map((project) => (
            <button
              key={project.project_id}
              type="button"
              className="marketplace-card"
              onClick={() => setSelected(project)}
            >
              <span className="marketplace-card-icon">
                <ProjectIcon
                  key={project.icon_url ?? project.project_id}
                  src={project.icon_url}
                  fallback={<Package />}
                />
              </span>
              <span className="marketplace-card-body">
                <strong>{project.title}</strong>
                <span>{project.description}</span>
                <span className="marketplace-card-meta">
                  <Download aria-hidden="true" />
                  {numberFormat.format(project.downloads)}
                </span>
              </span>
            </button>
          ))}
        </div>
      ) : null}

      {projects.length < totalHits ? (
        <Button
          variant="secondary"
          disabled={isLoading || isLoadingMore}
          onClick={() => void loadProjects(projects.length, true)}
        >
          {isLoadingMore ? (
            <>
              <Spinner size="sm" />
              {t`Loading...`}
            </>
          ) : (
            t`Load more`
          )}
        </Button>
      ) : null}

      <Dialog
        className="marketplace-dialog"
        open={selected !== null}
        onClose={() => setSelected(null)}
        title={selected?.title ?? t`Project`}
      >
        {selected ? (
          <div className="marketplace-detail">
            <div className="marketplace-detail-head">
              <span className="marketplace-detail-icon">
                <ProjectIcon
                  key={selected.icon_url ?? selected.project_id}
                  src={selected.icon_url}
                  fallback={<Layers />}
                />
              </span>
              <div>
                <p className="marketplace-detail-description">
                  {selected.description}
                </p>
                <p className="marketplace-detail-meta">
                  {selected.author ? `${selected.author} · ` : ""}
                  {numberFormat.format(selected.downloads)} {t`downloads`}
                </p>
                {selected.categories.length > 0 ? (
                  <span className="marketplace-categories">
                    {selected.categories.slice(0, 4).map((category) => (
                      <span key={category}>{category}</span>
                    ))}
                  </span>
                ) : null}
              </div>
            </div>

            <p className="marketplace-note">
              {activeInstance
                ? t`Install into ${activeInstance.name} (${activeInstance.minecraftVersion}).`
                : t`Create an instance before installing content.`}
            </p>

            {installBlockedReason ? (
              <p className="marketplace-warning">{installBlockedReason}</p>
            ) : null}
            {versionsError ? (
              <p className="marketplace-error" role="alert">
                {versionsError}
              </p>
            ) : null}

            <h3 className="marketplace-versions-title">{t`Versions`}</h3>

            {versionsLoading ? (
              <p className="marketplace-status">
                <Spinner size="sm" />
                {t`Loading versions...`}
              </p>
            ) : versions.length === 0 ? (
              <p className="marketplace-note">{t`No compatible versions found.`}</p>
            ) : (
              <ul className="marketplace-version-list">
                {versions.slice(0, 10).map((version) => {
                  const installed = activeInstance?.installedContent.some(
                    (content) => content.versionId === version.id,
                  );

                  return (
                    <li key={version.id} className="marketplace-version">
                      <div>
                        <strong>{version.version_number}</strong>
                        <span>
                          {version.game_versions.join(", ")} ·{" "}
                          {version.loaders.join(", ")}
                        </span>
                      </div>
                      <Button
                        size="sm"
                        variant={installed ? "ghost" : "primary"}
                        icon
                        aria-label={
                          installed
                            ? t`Installed`
                            : installingVersionId === version.id
                              ? t`Installing...`
                              : t`Install`
                        }
                        disabled={
                          Boolean(installBlockedReason) ||
                          installed ||
                          installingVersionId !== null
                        }
                        onClick={() => void handleInstall(version)}
                      >
                        {installed ? (
                          <Check />
                        ) : installingVersionId === version.id ? (
                          <Spinner size="sm" label={t`Installing...`} />
                        ) : (
                          <Download />
                        )}
                      </Button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        ) : null}
      </Dialog>
    </section>
  );
}
