import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import {
  addOfflineProfile as addOfflineProfileRequest,
  deleteProfileSkin as deleteProfileSkinRequest,
  fetchProfiles,
  readProfileSkin as readProfileSkinRequest,
  removeProfile as removeProfileRequest,
  saveProfileSkin as saveProfileSkinRequest,
  setActiveProfile as setActiveProfileRequest,
  setActiveProfileSkin as setActiveProfileSkinRequest,
} from "./api/profiles";
import type {
  OfflineProfile,
  ProfileSkinSource,
  ProfileStore,
} from "./types";

interface ProfileContextValue {
  profiles: OfflineProfile[];
  activeProfile: OfflineProfile | null;
  isLoading: boolean;
  addOfflineProfile: (username: string) => Promise<void>;
  removeProfile: (profileId: string) => Promise<void>;
  setActiveProfile: (profileId: string | null) => Promise<void>;
  saveProfileSkin: (
    profileId: string,
    name: string,
    model: "classic" | "slim",
    data: string,
    source?: ProfileSkinSource,
  ) => Promise<void>;
  readProfileSkin: (profileId: string, skinId: string) => Promise<string>;
  setActiveProfileSkin: (profileId: string, skinId: string) => Promise<void>;
  deleteProfileSkin: (profileId: string, skinId: string) => Promise<void>;
}

const ProfileContext = createContext<ProfileContextValue | null>(null);

const EMPTY_STORE: ProfileStore = { profiles: [], activeProfileId: null };

export function ProfileProvider({ children }: { children: ReactNode }) {
  const [store, setStore] = useState<ProfileStore>(EMPTY_STORE);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    void (async () => {
      try {
        const next = await fetchProfiles();
        if (!cancelled) {
          setStore(next);
        }
      } catch {
        // Keep the empty state; the Play page shows actionable errors.
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  const addOfflineProfile = useCallback(async (username: string) => {
    setStore(await addOfflineProfileRequest(username));
  }, []);

  const removeProfile = useCallback(async (profileId: string) => {
    setStore(await removeProfileRequest(profileId));
  }, []);

  const setActiveProfile = useCallback(async (profileId: string | null) => {
    setStore(await setActiveProfileRequest(profileId));
  }, []);

  const saveProfileSkin = useCallback(
    async (
      profileId: string,
      name: string,
      model: "classic" | "slim",
      data: string,
      source: ProfileSkinSource = "local",
    ) => {
      setStore(
        await saveProfileSkinRequest(profileId, name, model, data, source),
      );
    },
    [],
  );

  const readProfileSkin = useCallback(async (profileId: string, skinId: string) => {
    return readProfileSkinRequest(profileId, skinId);
  }, []);

  const setActiveProfileSkin = useCallback(
    async (profileId: string, skinId: string) => {
      setStore(await setActiveProfileSkinRequest(profileId, skinId));
    },
    [],
  );

  const deleteProfileSkin = useCallback(
    async (profileId: string, skinId: string) => {
      setStore(await deleteProfileSkinRequest(profileId, skinId));
    },
    [],
  );

  const activeProfile = useMemo(
    () =>
      store.profiles.find((profile) => profile.id === store.activeProfileId) ??
      null,
    [store],
  );

  const value = useMemo<ProfileContextValue>(
    () => ({
      profiles: store.profiles,
      activeProfile,
      isLoading,
      addOfflineProfile,
      removeProfile,
      setActiveProfile,
      saveProfileSkin,
      readProfileSkin,
      setActiveProfileSkin,
      deleteProfileSkin,
    }),
    [
      store.profiles,
      activeProfile,
      isLoading,
      addOfflineProfile,
      removeProfile,
      setActiveProfile,
      saveProfileSkin,
      readProfileSkin,
      setActiveProfileSkin,
      deleteProfileSkin,
    ],
  );

  return <ProfileContext.Provider value={value}>{children}</ProfileContext.Provider>;
}

export function useProfiles(): ProfileContextValue {
  const context = useContext(ProfileContext);

  if (!context) {
    throw new Error("useProfiles must be used inside <ProfileProvider>");
  }

  return context;
}
