import { msg } from "@lingui/core/macro";
import type { MessageDescriptor } from "@lingui/core";
import type { SeedCategory } from "./types";

export const SEED_CATEGORIES: Array<{
  value: SeedCategory | "all";
  label: MessageDescriptor;
}> = [
  { value: "all", label: msg`All` },
  { value: "village", label: msg`Village spawn` },
  { value: "biome", label: msg`Rare biomes` },
  { value: "structure", label: msg`Structures` },
  { value: "island", label: msg`Islands` },
  { value: "classic", label: msg`Classics` },
];
