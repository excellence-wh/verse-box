import { invoke, isTauri } from "@tauri-apps/api/core";
import type {
  OfflineProfile,
  ProfileSkin,
  ProfileSkinSource,
  ProfileStore,
} from "../types";

const STORAGE_KEY = "verse-box.profiles";
const SKIN_DATA_KEY = "verse-box.skin-data";
const USERNAME_PATTERN = /^[A-Za-z0-9_]{3,16}$/;

function readLocal(): ProfileStore {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as ProfileStore;
      if (Array.isArray(parsed.profiles)) {
        return {
          ...parsed,
          profiles: parsed.profiles.map((profile) => ({
            ...profile,
            skins: profile.skins ?? [],
            activeSkinId: profile.activeSkinId ?? null,
          })),
        };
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
      skins: [],
      activeSkinId: null,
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

function readSkinData(): Record<string, string> {
  try {
    const raw = window.localStorage.getItem(SKIN_DATA_KEY);
    return raw ? (JSON.parse(raw) as Record<string, string>) : {};
  } catch {
    return {};
  }
}

function writeSkinData(data: Record<string, string>): void {
  window.localStorage.setItem(SKIN_DATA_KEY, JSON.stringify(data));
}

export async function saveProfileSkin(
  profileId: string,
  name: string,
  model: "classic" | "slim",
  data: string,
  source: ProfileSkinSource = "local",
): Promise<ProfileStore> {
  if (!isTauri()) {
    const store = readLocal();
    const profile = store.profiles.find((item) => item.id === profileId);
    if (!profile) throw new Error("Profile not found.");

    const skin: ProfileSkin = {
      id: crypto.randomUUID(),
      name: name.trim() || "Skin",
      fileName: "",
      model,
      source,
      createdAt: Date.now(),
    };
    profile.skins = [...profile.skins, skin];
    profile.activeSkinId = skin.id;

    const skinData = readSkinData();
    skinData[`${profileId}:${skin.id}`] = data;
    writeSkinData(skinData);
    writeLocal(store);
    return store;
  }

  return invoke<ProfileStore>("save_profile_skin", {
    profileId,
    name,
    model,
    data,
    source,
  });
}

export async function readProfileSkin(
  profileId: string,
  skinId: string,
): Promise<string> {
  if (!isTauri()) {
    const data = readSkinData()[`${profileId}:${skinId}`];
    if (!data) throw new Error("Skin not found.");
    return data;
  }

  return invoke<string>("read_profile_skin", { profileId, skinId });
}

export async function setActiveProfileSkin(
  profileId: string,
  skinId: string,
): Promise<ProfileStore> {
  if (!isTauri()) {
    const store = readLocal();
    const profile = store.profiles.find((item) => item.id === profileId);
    if (!profile) throw new Error("Profile not found.");
    if (!profile.skins.some((skin) => skin.id === skinId)) {
      throw new Error("Skin not found.");
    }
    profile.activeSkinId = skinId;
    writeLocal(store);
    return store;
  }

  return invoke<ProfileStore>("set_active_profile_skin", { profileId, skinId });
}

export async function deleteProfileSkin(
  profileId: string,
  skinId: string,
): Promise<ProfileStore> {
  if (!isTauri()) {
    const store = readLocal();
    const profile = store.profiles.find((item) => item.id === profileId);
    if (!profile) throw new Error("Profile not found.");
    profile.skins = profile.skins.filter((skin) => skin.id !== skinId);
    if (profile.activeSkinId === skinId) {
      profile.activeSkinId = profile.skins[0]?.id ?? null;
    }

    const skinData = readSkinData();
    delete skinData[`${profileId}:${skinId}`];
    writeSkinData(skinData);
    writeLocal(store);
    return store;
  }

  return invoke<ProfileStore>("delete_profile_skin", { profileId, skinId });
}
