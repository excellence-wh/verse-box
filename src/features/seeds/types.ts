import type { MessageDescriptor } from "@lingui/core";

export type SeedCategory = "village" | "biome" | "structure" | "island" | "classic";

export interface SeedEntry {
  id: string;
  seed: string;
  version: string;
  category: SeedCategory;
  atSpawn?: boolean;
  coordinates?: string;
  name: MessageDescriptor;
  description: MessageDescriptor;
}
