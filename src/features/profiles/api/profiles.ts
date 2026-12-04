import { invoke, isTauri } from "@tauri-apps/api/core";
import type { OfflineProfile, ProfileStore } from "../types";

const STORAGE_KEY = "verse-box.profiles";
const USERNAME_PATTERN = /^[A-Za-z0-9_]{3,16}$/;

function readLocal(): ProfileStore {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as ProfileStore;
      if (Array.isArray(parsed.profiles)) {
        return parsed;
      }
    }
  } catch {
    // Ignore invalid preview data.
  }

  return { profiles: [], activeProfileId: null };
}

function writeLocal(store: ProfileStore): void {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
}

export async function fetchProfiles(): Promise<ProfileStore> {
  if (!isTauri()) {
    return readLocal();
  }

  return invoke<ProfileStore>("list_profiles");
}

export async function addOfflineProfile(username: string): Promise<ProfileStore> {
  const name = username.trim();

  if (!USERNAME_PATTERN.test(name)) {
    throw new Error("Username must be 3-16 letters, numbers or underscores.");
  }

  if (!isTauri()) {
    const store = readLocal();
    if (
      store.profiles.some(
        (profile) => profile.username.toLowerCase() === name.toLowerCase(),
      )
    ) {
      throw new Error("This username is already saved.");
    }

    const profile: OfflineProfile = {
      id: crypto.randomUUID(),
      username: name,
      uuid: crypto.randomUUID(),
      createdAt: Date.now(),
    };
    const next = {
      profiles: [...store.profiles, profile],
      activeProfileId: profile.id,
    };

    writeLocal(next);
    return next;
  }

  return invoke<ProfileStore>("add_offline_profile", { username: name });
}

export async function removeProfile(profileId: string): Promise<ProfileStore> {
  if (!isTauri()) {
    const store = readLocal();
    const profiles = store.profiles.filter((profile) => profile.id !== profileId);
    const activeProfileId =
      store.activeProfileId === profileId
        ? (profiles[0]?.id ?? null)
        : store.activeProfileId;
    const next = { profiles, activeProfileId };

    writeLocal(next);
    return next;
  }

  return invoke<ProfileStore>("remove_profile", { profileId });
}

export async function setActiveProfile(profileId: string | null): Promise<ProfileStore> {
  if (!isTauri()) {
    const store = readLocal();
    const next = { ...store, activeProfileId: profileId };

    writeLocal(next);
    return next;
  }

  return invoke<ProfileStore>("set_active_profile", { profileId });
}
