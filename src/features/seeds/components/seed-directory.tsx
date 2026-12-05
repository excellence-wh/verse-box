import { useLingui } from "@lingui/react/macro";
import { Check, Copy, Search, Sprout } from "lucide-react";
import { Button, Input, useToast } from "puxel";
import { useEffect, useMemo, useRef, useState } from "react";
import { copySeedToClipboard } from "../api/clipboard";
import { SEED_CATEGORIES } from "../categories";
import { SEED_ENTRIES } from "../data";
import type { SeedCategory, SeedEntry } from "../types";
import { filterSeeds } from "../utils";
import "./seed-directory.css";

export function SeedDirectory() {
  const { t, i18n } = useLingui();
  const { toast } = useToast();
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<SeedCategory | "all">("all");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const copiedTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copiedTimerRef.current !== null) {
        window.clearTimeout(copiedTimerRef.current);
      }
    };
  }, []);

  const seeds = useMemo(
    () => filterSeeds(SEED_ENTRIES, query, category, i18n),
    [query, category, i18n, i18n.locale],
  );

  const handleCopy = async (seed: SeedEntry) => {
    try {
      await copySeedToClipboard(seed.seed);
      setCopiedId(seed.id);
      toast(t`Seed copied`, { variant: "success" });

      if (copiedTimerRef.current !== null) {
        window.clearTimeout(copiedTimerRef.current);
      }
      copiedTimerRef.current = window.setTimeout(() => setCopiedId(null), 1800);
    } catch {
      toast(t`Failed to copy seed.`, { variant: "danger" });
    }
  };

  return (
    <section className="seeds-page">
      <header className="seeds-head">
        <span className="seeds-icon" aria-hidden="true">
          <Sprout />
        </span>
        <div>
          <h1 className="seeds-title">{t`Seed directory`}</h1>
          <p className="seeds-description">
            {t`Curated Java Edition seeds for your next world. Copy one and paste it when creating a world.`}
          </p>
        </div>
      </header>

      <p className="seeds-note">
        {t`Seeds are version-sensitive. Structures and coordinates may shift between versions, so verify in a test world first.`}
        <br />
        {t`Coordinates without a Y value are listed as (x, z).`}
      </p>

      <div className="seeds-toolbar">
        <div className="seeds-search">
          <Search aria-hidden="true" />
          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t`Search seeds...`}
            aria-label={t`Search seeds`}
          />
        </div>

        <div className="seeds-tabs" role="tablist" aria-label={t`Seed categories`}>
          {SEED_CATEGORIES.map((item) => {
            const isActive = category === item.value;

            return (
              <button
                key={item.value}
                type="button"
                role="tab"
                aria-selected={isActive}
                className={`seeds-tab${isActive ? " seeds-tab--active" : ""}`}
                onClick={() => setCategory(item.value)}
              >
                {i18n._(item.label)}
              </button>
            );
          })}
        </div>

        <p className="seeds-count" aria-live="polite">
          {t`Results: ${seeds.length}`}
        </p>
      </div>

      {seeds.length === 0 ? (
        <p className="seeds-empty">{t`No seeds match your search.`}</p>
      ) : (
        <div className="seeds-grid">
          {seeds.map((seed) => {
            const isCopied = copiedId === seed.id;

            return (
              <article key={seed.id} className="seed-card">
                <div className="seed-card-head">
                  <h2 className="seed-card-title">{i18n._(seed.name)}</h2>
                  <Button
                    size="sm"
                    variant={isCopied ? "ghost" : "primary"}
                    icon
                    aria-label={
                      isCopied ? t`Copied` : t`Copy seed ${seed.seed}`
                    }
                    onClick={() => void handleCopy(seed)}
                  >
                    {isCopied ? <Check /> : <Copy />}
                  </Button>
                </div>

                <button
                  type="button"
                  className="seed-value"
                  aria-label={t`Copy seed ${seed.seed}`}
                  onClick={() => void handleCopy(seed)}
                >
                  <span>{seed.seed}</span>
                  {isCopied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
                </button>

                <p className="seed-description">{i18n._(seed.description)}</p>

                <div className="seed-meta">
                  <span className="seed-badge">{seed.version}</span>
                  <span className="seed-badge">{t`Java Edition`}</span>
                  {seed.atSpawn ? (
                    <span className="seed-location">{t`At spawn`}</span>
                  ) : null}
                  {seed.coordinates ? (
                    <span className="seed-location">
                      {t`Coordinates`}: {seed.coordinates}
                    </span>
                  ) : null}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
