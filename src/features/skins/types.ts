export type SkinModel = "classic" | "slim";

export interface MarketSkin {
  id: string;
  shortId: string;
  name: string | null;
  variant: SkinModel | null;
  texture: string;
  imageUrl: string;
  createdAt: number;
  source: string;
}

export interface MarketSkinPage {
  skins: MarketSkin[];
  nextCursor: string | null;
}
