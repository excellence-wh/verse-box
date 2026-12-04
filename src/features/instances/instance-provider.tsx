import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import {
  createInstance as createInstanceRequest,
  fetchInstances,
  installInstance as installInstanceRequest,
  launchInstance as launchInstanceRequest,
  removeInstance as removeInstanceRequest,
  setActiveInstance as setActiveInstanceRequest,
  type CreateInstanceInput,
} from "./api/instances";
import type { GameInstance, InstanceStore } from "./types";

interface InstanceContextValue {
  instances: GameInstance[];
  activeInstance: GameInstance | null;
  isLoading: boolean;
  createInstance: (input: CreateInstanceInput) => Promise<GameInstance | null>;
  removeInstance: (instanceId: string) => Promise<void>;
  setActiveInstance: (instanceId: string | null) => Promise<void>;
  installInstance: (instanceId: string) => Promise<void>;
  launchInstance: (instanceId: string) => Promise<number>;
  refresh: () => Promise<void>;
}

const InstanceContext = createContext<InstanceContextValue | null>(null);

const EMPTY_STORE: InstanceStore = { instances: [], activeInstanceId: null };

export function InstanceProvider({ children }: { children: ReactNode }) {
  const [store, setStore] = useState<InstanceStore>(EMPTY_STORE);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    void (async () => {
      try {
        const next = await fetchInstances();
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

  const createInstance = useCallback(async (input: CreateInstanceInput) => {
    const next = await createInstanceRequest(input);
    setStore(next);
    return next.instances.find((instance) => instance.id === next.activeInstanceId) ?? null;
  }, []);

  const removeInstance = useCallback(async (instanceId: string) => {
    setStore(await removeInstanceRequest(instanceId));
  }, []);

  const setActiveInstance = useCallback(async (instanceId: string | null) => {
    setStore(await setActiveInstanceRequest(instanceId));
  }, []);

  const installInstance = useCallback(async (instanceId: string) => {
    setStore(await installInstanceRequest(instanceId));
  }, []);

  const launchInstance = useCallback(async (instanceId: string) => {
    return launchInstanceRequest(instanceId);
  }, []);

  const refresh = useCallback(async () => {
    setStore(await fetchInstances());
  }, []);

  const activeInstance = useMemo(
    () =>
      store.instances.find((instance) => instance.id === store.activeInstanceId) ??
      null,
    [store],
  );

  const value = useMemo<InstanceContextValue>(
    () => ({
      instances: store.instances,
      activeInstance,
      isLoading,
      createInstance,
      removeInstance,
      setActiveInstance,
      installInstance,
      launchInstance,
      refresh,
    }),
    [
      store.instances,
      activeInstance,
      isLoading,
      createInstance,
      removeInstance,
      setActiveInstance,
      installInstance,
      launchInstance,
      refresh,
    ],
  );

  return <InstanceContext.Provider value={value}>{children}</InstanceContext.Provider>;
}

export function useInstances(): InstanceContextValue {
  const context = useContext(InstanceContext);

  if (!context) {
    throw new Error("useInstances must be used inside <InstanceProvider>");
  }

  return context;
}
