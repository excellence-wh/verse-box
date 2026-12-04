export interface OfflineProfile {
  id: string;
  username: string;
  uuid: string;
  createdAt: number;
  skins: ProfileSkin[];
  activeSkinId: string | null;
}

export interface ProfileSkin {
  id: string;
  name: string;
  fileName: string;
  model: "classic" | "slim";
  source: "local";
  createdAt: number;
}

export interface ProfileStore {
  profiles: OfflineProfile[];
  activeProfileId: string | null;
}
