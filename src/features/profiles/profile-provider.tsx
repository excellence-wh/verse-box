import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import {
  addOfflineProfile as addOfflineProfileRequest,
  fetchProfiles,
  removeProfile as removeProfileRequest,
  setActiveProfile as setActiveProfileRequest,
} from "./api/profiles";
import type { OfflineProfile, ProfileStore } from "./types";

interface ProfileContextValue {
  profiles: OfflineProfile[];
  activeProfile: OfflineProfile | null;
  isLoading: boolean;
  addOfflineProfile: (username: string) => Promise<void>;
  removeProfile: (profileId: string) => Promise<void>;
  setActiveProfile: (profileId: string | null) => Promise<void>;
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
    }),
    [store.profiles, activeProfile, isLoading, addOfflineProfile, removeProfile, setActiveProfile],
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
