export type ModLoader = "vanilla" | "fabric" | "forge" | "neoforge" | "quilt";

export interface GameInstance {
  id: string;
  name: string;
  minecraftVersion: string;
  loader: ModLoader;
  directory: string;
  createdAt: number;
  lastPlayedAt: number | null;
  installed: boolean;
  installedAt: number | null;
  installedContent: InstalledContent[];
}

export interface InstalledContent {
  id: string;
  projectId: string;
  versionId: string;
  projectType: string;
  name: string;
  fileName: string;
  installedAt: number;
}

export interface InstanceStore {
  instances: GameInstance[];
  activeInstanceId: string | null;
}
