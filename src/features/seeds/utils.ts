import type { I18n } from "@lingui/core";
import type { SeedCategory, SeedEntry } from "./types";

export function filterSeeds(
  entries: SeedEntry[],
  query: string,
  category: SeedCategory | "all",
  i18n: I18n,
): SeedEntry[] {
  const term = query.trim().toLowerCase();

  return entries.filter((entry) => {
    if (category !== "all" && entry.category !== category) {
      return false;
    }
    if (!term) {
      return true;
    }

    return [
      entry.seed,
      entry.version,
      entry.coordinates ?? "",
      i18n._(entry.name),
      i18n._(entry.description),
    ]
      .join(" ")
      .toLowerCase()
      .includes(term);
  });
}
