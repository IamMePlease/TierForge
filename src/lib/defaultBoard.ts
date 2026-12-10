import type {
  BoardConfig,
  PlacementsMap,
  PublicTemplate,
  SavedRankingRecord,
  TierBoardState,
  TierItem,
  TierRow,
} from '../types/tier.ts';

export const DEFAULT_BOARD_CONFIG: BoardConfig = {
  title: 'Untitled Tier List',
  subtitle: 'Drag items into tiers or tap to rank on mobile',
  showHeader: true,
  tileSize: 'md',
  tileAspect: '1:1',
  imageFit: 'cover',
  tileStyle: 'dark',
  roundedTiles: true,
  captionMode: 'below',
  boardTheme: 'dark',
  showWatermark: true,
};

export const DEFAULT_TIERS: TierRow[] = [
  { id: 'tier-s', label: 'S', color: '#EF4444', textColorMode: 'auto' },
  { id: 'tier-a', label: 'A', color: '#F97316', textColorMode: 'auto' },
  { id: 'tier-b', label: 'B', color: '#F59E0B', textColorMode: 'auto' },
  { id: 'tier-c', label: 'C', color: '#84CC16', textColorMode: 'auto' },
  { id: 'tier-d', label: 'D', color: '#3B82F6', textColorMode: 'auto' },
];

export const DEFAULT_ITEMS: TierItem[] = [
  {
    id: 'starter-cortado',
    name: 'Cortado',
    kind: 'image',
    imageUrl: '/src/assets/images/item_espresso_cortado_1796917236125.jpg',
    note: 'Balanced double espresso & silky warm milk.',
  },
  {
    id: 'starter-pourover',
    name: 'V60 Pour Over',
    kind: 'image',
    imageUrl: '/src/assets/images/item_pour_over_1796917236250.jpg',
    note: 'Crisp single-origin filter extraction.',
  },
  {
    id: 'starter-matcha',
    name: 'Matcha Latte',
    kind: 'image',
    imageUrl: '/src/assets/images/item_matcha_latte_1796917236076.jpg',
    note: 'Ceremonial matcha over cold oat milk.',
  },
  {
    id: 'starter-ramen',
    name: 'Tonkotsu Ramen',
    kind: 'image',
    imageUrl: '/src/assets/images/item_ramen_tonkotsu_1796917236674.jpg',
    note: 'Rich 18-hour pork bone broth.',
  },
  {
    id: 'starter-synth',
    name: 'Analog Synth',
    kind: 'image',
    imageUrl: '/src/assets/images/item_synth_analog_1796917237294.jpg',
    note: 'Tactile desktop polyphonic synthesizer.',
  },
  {
    id: 'starter-keyboard',
    name: '65% Mechanical',
    kind: 'image',
    imageUrl: '/src/assets/images/item_mech_keyboard_1796917237370.jpg',
    note: 'Custom aluminum gasket keyboard.',
  },
];

export function createInitialBoardState(): TierBoardState {
  const itemsMap: Record<string, TierItem> = {};
  for (const item of DEFAULT_ITEMS) {
    itemsMap[item.id] = item;
  }
  return {
    boardConfig: { ...DEFAULT_BOARD_CONFIG },
    tiers: DEFAULT_TIERS.map((t) => ({ ...t })),
    items: itemsMap,
    placements: {
      'tier-s': [],
      'tier-a': [],
      'tier-b': [],
      'tier-c': [],
      'tier-d': [],
      bench: DEFAULT_ITEMS.map((i) => i.id),
    },
  };
}

export function createBlankBoardState(): TierBoardState {
  return {
    boardConfig: { ...DEFAULT_BOARD_CONFIG, title: 'My Custom Tier List', subtitle: '' },
    tiers: DEFAULT_TIERS.map((t) => ({ ...t })),
    items: {},
    placements: {
      'tier-s': [],
      'tier-a': [],
      'tier-b': [],
      'tier-c': [],
      'tier-d': [],
      bench: [],
    },
  };
}

export function templateToBoardState(tpl: PublicTemplate): TierBoardState {
  const itemsMap: Record<string, TierItem> = {};
  for (const item of tpl.items) {
    itemsMap[item.id] = { ...item };
  }

  const tiers = tpl.tiers.map((t) => ({ ...t }));
  const placements: PlacementsMap = { bench: [] };
  for (const tier of tiers) {
    placements[tier.id] = [];
  }

  if (tpl.startMode === 'pre_ranked') {
    const placed = new Set<string>();
    for (const tier of tiers) {
      const ids = (tpl.initialPlacements[tier.id] ?? []).filter((id) => Boolean(itemsMap[id]));
      placements[tier.id] = ids;
      ids.forEach((id) => placed.add(id));
    }
    const benchIds = (tpl.initialPlacements.bench ?? []).filter(
      (id) => Boolean(itemsMap[id]) && !placed.has(id),
    );
    benchIds.forEach((id) => placed.add(id));
    for (const id of Object.keys(itemsMap)) {
      if (!placed.has(id)) benchIds.push(id);
    }
    placements.bench = benchIds;
  } else {
    placements.bench = tpl.items.map((i) => i.id);
  }

  return {
    boardConfig: {
      ...DEFAULT_BOARD_CONFIG,
      ...tpl.boardConfig,
      title: tpl.title,
      subtitle: tpl.description || tpl.boardConfig?.subtitle || '',
    },
    tiers,
    items: itemsMap,
    placements,
  };
}

export function rankingRecordToBoardState(rec: SavedRankingRecord): TierBoardState {
  const itemsMap: Record<string, TierItem> = {};
  for (const item of rec.items) {
    itemsMap[item.id] = { ...item };
  }
  const placements: PlacementsMap = { bench: [] };
  for (const tier of rec.tiers) {
    placements[tier.id] = [...(rec.placements[tier.id] ?? [])];
  }
  placements.bench = [...(rec.placements.bench ?? [])];

  return {
    boardConfig: { ...DEFAULT_BOARD_CONFIG, ...rec.boardConfig, title: rec.title, subtitle: rec.subtitle },
    tiers: rec.tiers.map((t) => ({ ...t })),
    items: itemsMap,
    placements,
  };
}
