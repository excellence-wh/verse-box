export interface OfflineProfile {
  id: string;
  username: string;
  uuid: string;
  createdAt: number;
}

export interface ProfileStore {
  profiles: OfflineProfile[];
  activeProfileId: string | null;
}
