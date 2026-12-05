import { invoke, isTauri } from "@tauri-apps/api/core";
import { openUrl } from "@tauri-apps/plugin-opener";
import { arrayBufferToBase64 } from "@/lib/base64";
import type { MarketSkin, MarketSkinPage, SkinModel } from "../types";

const API_BASE = "https://api.mineskin.org";
const TEXTURE_BASE = "https://textures.minecraft.net/texture";
const TEXTURE_PATTERN = /^[0-9a-f]{64}$/;
const SKIN_ID_PATTERN = /^[0-9a-f]{32}$/i;
const MAX_IMAGE_BYTES = 1024 * 1024;
const DEFAULT_PAGE_SIZE = 24;

interface MineSkinListEntry {
  uuid?: string;
  name?: string | null;
  variant?: string | null;
  url?: string | null;
  time?: number | null;
}

interface MineSkinListResponse {
  skins?: MineSkinListEntry[];
}

export interface ListMarketSkinsInput {
  query?: string;
  cursor?: string | null;
  size?: number;
}

export async function listMarketSkins(
  input: ListMarketSkinsInput = {},
): Promise<MarketSkinPage> {
  const size = Math.min(Math.max(input.size ?? DEFAULT_PAGE_SIZE, 1), 48);
  const query = input.query?.trim() ?? "";
  const cursor = input.cursor ?? null;

  if (cursor && !SKIN_ID_PATTERN.test(cursor)) {
    throw new Error("Invalid skin cursor.");
  }

  if (!isTauri()) {
    const params = new URLSearchParams({ size: String(size) });
    if (query) {
      params.set("filter", query);
    }

    const response = await fetch(
      `${API_BASE}/get/list/${cursor ?? "start"}?${params}`,
    );
    if (!response.ok) {
      throw new Error(`MineSkin request failed (${response.status}).`);
    }

    return mapPage((await response.json()) as MineSkinListResponse, size);
  }

  return invoke<MarketSkinPage>("list_market_skins", {
    query: query || null,
    cursor,
    size,
  });
}

export async function downloadMarketSkin(skin: MarketSkin): Promise<string> {
  if (!TEXTURE_PATTERN.test(skin.texture)) {
    throw new Error("Invalid skin texture.");
  }

  if (!isTauri()) {
    const response = await fetch(`${TEXTURE_BASE}/${skin.texture}`);
    if (!response.ok) {
      throw new Error(`Skin download failed (${response.status}).`);
    }

    const buffer = await response.arrayBuffer();
    if (buffer.byteLength > MAX_IMAGE_BYTES) {
      throw new Error("Skin file is too large.");
    }
    if ((await sha256Hex(buffer)) !== skin.texture.toLowerCase()) {
      throw new Error("Skin texture hash does not match.");
    }

    return arrayBufferToBase64(buffer);
  }

  return invoke<string>("download_market_skin", { texture: skin.texture });
}

export async function openExternal(url: string): Promise<void> {
  if (isTauri()) {
    await openUrl(url);
    return;
  }

  window.open(url, "_blank", "noopener,noreferrer");
}

function mapPage(data: MineSkinListResponse, size: number): MarketSkinPage {
  const entries = data.skins ?? [];
  const skins: MarketSkin[] = [];

  for (const entry of entries) {
    const id = entry.uuid ?? "";
    const texture = textureFromUrl(entry.url);
    if (!SKIN_ID_PATTERN.test(id) || !texture) {
      continue;
    }

    skins.push({
      id,
      shortId: id.slice(0, 8),
      name: entry.name?.trim() || null,
      variant: parseVariant(entry.variant),
      texture,
      imageUrl: `${TEXTURE_BASE}/${texture}`,
      createdAt: Math.round((entry.time ?? 0) * 1000),
      source: "mineskin",
    });
  }

  const lastId = entries[entries.length - 1]?.uuid ?? "";

  return {
    skins,
    nextCursor:
      entries.length >= size && SKIN_ID_PATTERN.test(lastId) ? lastId : null,
  };
}

function textureFromUrl(url: string | null | undefined): string | null {
  const texture = url?.split("/").pop() ?? "";
  return TEXTURE_PATTERN.test(texture) ? texture : null;
}

async function sha256Hex(buffer: ArrayBuffer): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", buffer);
  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}

function parseVariant(value: string | null | undefined): SkinModel | null {
  if (value === "classic" || value === "slim") {
    return value;
  }

  return null;
}
