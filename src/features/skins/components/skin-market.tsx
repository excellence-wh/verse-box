import { useLingui } from "@lingui/react/macro";
import { ExternalLink, RefreshCw, Search } from "lucide-react";
import { Button, Dialog, Field, Input, Select, Spinner, useToast } from "puxel";
import { useCallback, useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { useProfiles } from "@/features/profiles";
import {
  downloadMarketSkin,
  listMarketSkins,
  openExternal,
} from "../api/market";
import type { MarketSkin, SkinModel } from "../types";
import { skinMarketErrorMessage } from "../utils";
import { SkinBody } from "./skin-body";
import "./skin-market.css";

const PAGE_SIZE = 24;
const MINESKIN_URL = "https://mineskin.org";

export function SkinMarket() {
  const { t, i18n } = useLingui();
  const { toast } = useToast();
  const { activeProfile, saveProfileSkin } = useProfiles();
  const [query, setQuery] = useState("");
  const [submittedQuery, setSubmittedQuery] = useState("");
  const [skins, setSkins] = useState<MarketSkin[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<MarketSkin | null>(null);
  const [skinName, setSkinName] = useState("");
  const [model, setModel] = useState<SkinModel>("classic");
  const [isImporting, setIsImporting] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const requestRef = useRef(0);

  const dateFormat = new Intl.DateTimeFormat(i18n.locale, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });

  const skinLabel = (skin: MarketSkin) =>
    skin.name?.trim() || t`Skin ${skin.shortId}`;

  const loadSkins = useCallback(
    async (cursor: string | null, append: boolean) => {
      const requestId = ++requestRef.current;
      if (append) {
        setIsLoadingMore(true);
      } else {
        setIsLoading(true);
      }
      setError(null);

      try {
        const page = await listMarketSkins({
          query: submittedQuery,
          cursor,
          size: PAGE_SIZE,
        });
        if (requestRef.current !== requestId) return;

        setSkins((current) => {
          if (!append) return page.skins;

          const known = new Set(current.map((skin) => skin.id));
          return [
            ...current,
            ...page.skins.filter((skin) => !known.has(skin.id)),
          ];
        });
        setNextCursor(page.nextCursor);
      } catch (loadError) {
        if (requestRef.current === requestId) {
          setError(skinMarketErrorMessage(loadError));
        }
      } finally {
        if (requestRef.current === requestId) {
          setIsLoading(false);
          setIsLoadingMore(false);
        }
      }
    },
    [submittedQuery],
  );

  useEffect(() => {
    void loadSkins(null, false);
  }, [loadSkins]);

  const openSkin = (skin: MarketSkin) => {
    setSelected(skin);
    setSkinName(skinLabel(skin));
    setModel(skin.variant ?? "classic");
    setImportError(null);
  };

  const handleCredit = async () => {
    try {
      await openExternal(MINESKIN_URL);
    } catch (openError) {
      toast(skinMarketErrorMessage(openError), { variant: "danger" });
    }
  };

  const handleSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const next = query.trim();

    if (next === submittedQuery) {
      void loadSkins(null, false);
      return;
    }

    setSubmittedQuery(next);
  };

  const handleImport = async () => {
    if (!selected || !activeProfile) return;

    setIsImporting(true);
    setImportError(null);

    try {
      const data = await downloadMarketSkin(selected);
      const name = skinName.trim() || skinLabel(selected);
      await saveProfileSkin(activeProfile.id, name, model, data, "mineskin");
      toast(t`Skin saved`, { variant: "success" });
      setSelected(null);
    } catch (importFailure) {
      setImportError(skinMarketErrorMessage(importFailure));
    } finally {
      setIsImporting(false);
    }
  };

  if (!activeProfile) {
    return (
      <section className="skin-market">
        <p className="skin-market-note">{t`Create an offline profile first.`}</p>
      </section>
    );
  }

  return (
    <section className="skin-market">
      <div className="skin-market-head">
        <div>
          <h2 className="skin-market-title">{t`Skin marketplace`}</h2>
          <p className="skin-market-note">
            {t`Browse public skins from the open-source MineSkin gallery.`}
          </p>
        </div>
        <Button
          size="sm"
          variant="secondary"
          icon
          aria-label={t`Refresh`}
          disabled={isLoading || isLoadingMore}
          onClick={() => void loadSkins(null, false)}
        >
          {isLoading || isLoadingMore ? <Spinner size="sm" /> : <RefreshCw />}
        </Button>
      </div>

      <form className="skin-market-search" onSubmit={handleSearch}>
        <Input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t`Search skins...`}
        />
        <Button type="submit" variant="primary" icon aria-label={t`Search`}>
          <Search />
        </Button>
      </form>

      {error ? (
        <p className="skin-market-error" role="alert">
          {error}
        </p>
      ) : null}

      {isLoading ? (
        <p className="skin-market-status">
          <Spinner size="sm" />
          {t`Loading skins...`}
        </p>
      ) : null}

      {!isLoading && skins.length === 0 ? (
        <p className="skin-market-note">{t`No skins found.`}</p>
      ) : null}

      {skins.length > 0 ? (
        <div className="skin-market-grid">
          {skins.map((skin) => (
            <button
              key={skin.id}
              type="button"
              className="skin-market-card"
              onClick={() => openSkin(skin)}
            >
              <SkinBody src={skin.imageUrl} variant={skin.variant} scale={2} />
              <span className="skin-market-card-name">{skinLabel(skin)}</span>
              <span className="skin-market-card-meta">
                {skin.createdAt > 0
                  ? dateFormat.format(skin.createdAt)
                  : t`MineSkin`}
              </span>
            </button>
          ))}
        </div>
      ) : null}

      {nextCursor ? (
        <Button
          variant="secondary"
          disabled={isLoadingMore || isLoading}
          onClick={() => void loadSkins(nextCursor, true)}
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

      <button
        type="button"
        className="skin-market-credit"
        onClick={() => void handleCredit()}
      >
        {t`Powered by MineSkin`}
        <ExternalLink aria-hidden="true" />
      </button>

      <Dialog
        className="skin-market-dialog"
        open={selected !== null}
        onClose={() => setSelected(null)}
        title={selected ? skinLabel(selected) : t`Skin`}
      >
        {selected ? (
          <div className="skin-market-detail">
            <div className="skin-market-preview">
              <SkinBody
                src={selected.imageUrl}
                variant={selected.variant}
                scale={4}
              />
            </div>
            <div className="skin-market-fields">
              <p className="skin-market-note">
                {t`Skins are public uploads from MineSkin. Choose a name and model before adding it to your profile.`}
              </p>
              <Field label={t`Skin name`}>
                {(fieldProps) => (
                  <Input
                    {...fieldProps}
                    maxLength={32}
                    value={skinName}
                    onChange={(event) => setSkinName(event.target.value)}
                  />
                )}
              </Field>
              <Field label={t`Model`}>
                {(fieldProps) => (
                  <Select
                    {...fieldProps}
                    value={model}
                    onChange={(event) =>
                      setModel(event.target.value as SkinModel)
                    }
                  >
                    <option value="classic">{t`Classic`}</option>
                    <option value="slim">{t`Slim`}</option>
                  </Select>
                )}
              </Field>
              {importError ? (
                <p className="skin-market-error" role="alert">
                  {importError}
                </p>
              ) : null}
              <Button
                type="button"
                variant="primary"
                disabled={isImporting}
                onClick={() => void handleImport()}
              >
                {isImporting ? (
                  <>
                    <Spinner size="sm" />
                    {t`Adding...`}
                  </>
                ) : (
                  t`Add to profile`
                )}
              </Button>
            </div>
          </div>
        ) : null}
      </Dialog>
    </section>
  );
}
