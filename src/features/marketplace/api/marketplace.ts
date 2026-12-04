import { invoke, isTauri } from "@tauri-apps/api/core";
import type {
  MarketplaceProject,
  MarketplaceSearchResponse,
  MarketplaceType,
  MarketplaceVersion,
} from "../types";

const API_BASE = "https://api.modrinth.com/v2";

export interface SearchMarketplaceInput {
  query: string;
  projectType?: MarketplaceType;
  index?: string;
  limit?: number;
  offset?: number;
}

export async function searchMarketplace(
  input: SearchMarketplaceInput,
): Promise<MarketplaceSearchResponse> {
  const index = input.index ?? "downloads";
  const limit = input.limit ?? 20;
  const offset = input.offset ?? 0;

  if (!isTauri()) {
    const params = new URLSearchParams({
      query: input.query,
      index,
      limit: String(limit),
      offset: String(offset),
    });

    if (input.projectType) {
      params.set(
        "facets",
        JSON.stringify([[`project_type:${input.projectType}`]]),
      );
    }

    const response = await fetch(`${API_BASE}/search?${params}`);
    if (!response.ok) {
      throw new Error(`Modrinth search failed (${response.status}).`);
    }
    return (await response.json()) as MarketplaceSearchResponse;
  }

  return invoke<MarketplaceSearchResponse>("search_marketplace", {
    query: input.query,
    projectType: input.projectType ?? null,
    index,
    limit,
    offset,
  });
}

export async function getMarketplaceProject(
  idOrSlug: string,
): Promise<MarketplaceProject> {
  if (!isTauri()) {
    const response = await fetch(`${API_BASE}/project/${idOrSlug}`);
    if (!response.ok) {
      throw new Error(`Modrinth project failed (${response.status}).`);
    }
    return (await response.json()) as MarketplaceProject;
  }

  return invoke<MarketplaceProject>("get_marketplace_project", { idOrSlug });
}

export async function getMarketplaceVersions(
  projectId: string,
  gameVersion?: string | null,
  loader?: string | null,
): Promise<MarketplaceVersion[]> {
  if (!isTauri()) {
    const params = new URLSearchParams();
    if (gameVersion) {
      params.set("game_versions", JSON.stringify([gameVersion]));
    }
    if (loader) {
      params.set("loaders", JSON.stringify([loader]));
    }
    const query = params.toString();
    const response = await fetch(
      `${API_BASE}/project/${projectId}/version${query ? `?${query}` : ""}`,
    );
    if (!response.ok) {
      throw new Error(`Modrinth versions failed (${response.status}).`);
    }
    return (await response.json()) as MarketplaceVersion[];
  }

  return invoke<MarketplaceVersion[]>("get_marketplace_versions", {
    projectId,
    gameVersion: gameVersion ?? null,
    loader: loader ?? null,
  });
}

export async function installMarketplaceVersion(
  instanceId: string,
  versionId: string,
  projectType: MarketplaceType,
): Promise<void> {
  if (!isTauri()) {
    throw new Error("Installing marketplace content is only available in the desktop app.");
  }

  await invoke("install_marketplace_version", {
    instanceId,
    versionId,
    projectType,
  });
}
