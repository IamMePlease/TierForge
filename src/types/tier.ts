export type TileSize = 'sm' | 'md' | 'lg';
export type TileAspect = '1:1' | '3:4' | '4:3';
export type ImageFit = 'contain' | 'cover';
export type TileStyle = 'dark' | 'white' | 'transparent';
export type CaptionMode = 'none' | 'below' | 'overlay';
export type BoardTheme = 'dark' | 'black' | 'light';
export type StartMode = 'empty' | 'pre_ranked';

export interface BoardConfig {
  title: string;
  subtitle: string;
  showHeader: boolean;
  tileSize: TileSize;
  tileAspect: TileAspect;
  imageFit: ImageFit;
  tileStyle: TileStyle;
  roundedTiles: boolean;
  captionMode: CaptionMode;
  boardTheme: BoardTheme;
  showWatermark: boolean;
}

export interface TierRow {
  id: string;
  label: string;
  color: string;
  textColorMode: 'auto' | 'custom';
  customTextColor?: string;
}

export type TierItemKind = 'both' | 'image-only' | 'text' | 'image';

export interface TierItem {
  id: string;
  name: string;
  kind: TierItemKind;
  imageUrl?: string;
  bgColor?: string;
  textColor?: string;
  note?: string;
}

export type PlacementsMap = Record<string, string[]>; // key is tier.id or 'bench', value is ordered item IDs

export interface TierBoardState {
  boardConfig: BoardConfig;
  tiers: TierRow[];
  items: Record<string, TierItem>;
  placements: PlacementsMap;
}

export interface AuthUser {
  id: number;
  uid: string;
  email: string;
  username: string;
  displayName: string;
  emailVerified: boolean;
}

export interface PublicTemplate {
  id: number;
  slug: string;
  authorId: number | null;
  authorName: string;
  title: string;
  description: string;
  category: string;
  tags: string[];
  coverUrl: string;
  startMode: StartMode;
  boardConfig: BoardConfig;
  tiers: TierRow[];
  items: TierItem[];
  initialPlacements: PlacementsMap;
  useCount: number;
  isPublic: boolean;
  createdAt: string;
  updatedAt: string;
  isOwner?: boolean;
}

export interface SavedRankingRecord {
  id: number;
  shareId: string;
  userId: number | null;
  templateId: number | null;
  templateSlug: string | null;
  title: string;
  subtitle: string;
  boardConfig: BoardConfig;
  tiers: TierRow[];
  items: TierItem[];
  placements: PlacementsMap;
  isPublic: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface LocalGuestRanking {
  localKey: string;
  templateId: number | null;
  templateSlug: string | null;
  title: string;
  updatedAt: number;
  state: TierBoardState;
  itemCount: number;
  rankedCount: number;
}

export interface ConsensusItemStat {
  itemId: string;
  totalVotes: number;
  averageScore: number; // 0..100 where top tier = 100
  topTierId: string;
  topTierLabel: string;
  topTierColor: string;
  distribution: Record<string, number>; // tierId -> count
}
