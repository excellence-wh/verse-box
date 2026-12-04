import { invoke, isTauri } from "@tauri-apps/api/core";
import type { GameInstance, InstanceStore, ModLoader } from "../types";

const STORAGE_KEY = "verse-box.instances";
const VERSION_PATTERN = /^[A-Za-z0-9._+-]{1,32}$/;
const FALLBACK_VERSIONS = [
  "1.21.4",
  "1.21.1",
  "1.20.6",
  "1.20.4",
  "1.20.1",
  "1.19.4",
  "1.18.2",
  "1.17.1",
  "1.16.5",
  "1.12.2",
  "1.8.9",
];

export interface CreateInstanceInput {
  name: string;
  minecraftVersion: string;
  loader: ModLoader;
}

function readLocal(): InstanceStore {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as InstanceStore;
      if (Array.isArray(parsed.instances)) {
        return parsed;
      }
    }
  } catch {
    // Ignore invalid preview data.
  }

  return { instances: [], activeInstanceId: null };
}

function writeLocal(store: InstanceStore): void {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
}

export async function fetchInstances(): Promise<InstanceStore> {
  if (!isTauri()) {
    return readLocal();
  }

  return invoke<InstanceStore>("list_instances");
}

export async function createInstance(input: CreateInstanceInput): Promise<InstanceStore> {
  const name = input.name.trim();
  const minecraftVersion = input.minecraftVersion.trim();

  if (!name) {
    throw new Error("Instance name is required.");
  }
  if (!VERSION_PATTERN.test(minecraftVersion)) {
    throw new Error("Minecraft version contains invalid characters.");
  }

  if (!isTauri()) {
    const store = readLocal();
    if (
      store.instances.some(
        (instance) => instance.name.toLowerCase() === name.toLowerCase(),
      )
    ) {
      throw new Error("An instance with this name already exists.");
    }

    const instance: GameInstance = {
      id: crypto.randomUUID(),
      name,
      minecraftVersion,
      loader: input.loader,
      directory: "",
      createdAt: Date.now(),
      lastPlayedAt: null,
      installed: false,
      installedAt: null,
      installedContent: [],
    };
    const next = {
      instances: [...store.instances, instance],
      activeInstanceId: instance.id,
    };

    writeLocal(next);
    return next;
  }

  return invoke<InstanceStore>("create_instance", {
    name,
    minecraftVersion,
    loader: input.loader,
  });
}

export async function removeInstance(instanceId: string): Promise<InstanceStore> {
  if (!isTauri()) {
    const store = readLocal();
    const instances = store.instances.filter((instance) => instance.id !== instanceId);
    const activeInstanceId =
      store.activeInstanceId === instanceId
        ? (instances[0]?.id ?? null)
        : store.activeInstanceId;
    const next = { instances, activeInstanceId };

    writeLocal(next);
    return next;
  }

  return invoke<InstanceStore>("remove_instance", { instanceId });
}

export async function setActiveInstance(instanceId: string | null): Promise<InstanceStore> {
  if (!isTauri()) {
    const store = readLocal();
    const next = { ...store, activeInstanceId: instanceId };

    writeLocal(next);
    return next;
  }

  return invoke<InstanceStore>("set_active_instance", { instanceId });
}

export async function installInstance(instanceId: string): Promise<InstanceStore> {
  if (!isTauri()) {
    const store = readLocal();
    const instances = store.instances.map((instance) =>
      instance.id === instanceId
        ? { ...instance, installed: true, installedAt: Date.now() }
        : instance,
    );
    const next = { ...store, instances };

    writeLocal(next);
    return next;
  }

  return invoke<InstanceStore>("install_instance", { instanceId });
}

export async function launchInstance(instanceId: string): Promise<number> {
  if (!isTauri()) {
    throw new Error("Launching is only available in the desktop app.");
  }

  return invoke<number>("launch_instance", { instanceId });
}

export async function fetchMinecraftVersions(): Promise<string[]> {
  if (!isTauri()) {
    return FALLBACK_VERSIONS;
  }

  return invoke<string[]>("list_minecraft_versions");
}
