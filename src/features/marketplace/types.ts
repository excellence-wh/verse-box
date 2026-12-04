export type MarketplaceType = "mod" | "resourcepack" | "shader" | "modpack";

export interface MarketplaceProject {
  project_id: string;
  slug: string;
  title: string;
  description: string;
  project_type: MarketplaceType;
  downloads: number;
  categories: string[];
  icon_url: string | null;
  author: string | null;
}

export interface MarketplaceSearchResponse {
  hits: MarketplaceProject[];
  offset: number;
  limit: number;
  total_hits: number;
}

export interface MarketplaceVersion {
  id: string;
  project_id: string;
  name: string;
  version_number: string;
  game_versions: string[];
  loaders: string[];
  date_published: string;
  files: MarketplaceFile[];
}

export interface MarketplaceFile {
  url: string;
  filename: string;
  primary: boolean;
  hashes: {
    sha1?: string | null;
    sha512?: string | null;
  };
}
