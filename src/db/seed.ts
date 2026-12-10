import crypto from 'node:crypto';
import { count } from 'drizzle-orm';
import { db, ensureSchema, hasDatabaseConfig } from './index.ts';
import { rankings, templates } from './schema.ts';
import type {
  BoardConfig,
  ConsensusItemStat,
  PlacementsMap,
  PublicTemplate,
  TierItem,
  TierRow,
} from '../types/tier.ts';

const defaultBoardConfig = (title: string, subtitle: string): BoardConfig => ({
  title,
  subtitle,
  showHeader: true,
  tileSize: 'md',
  tileAspect: '1:1',
  imageFit: 'cover',
  tileStyle: 'dark',
  roundedTiles: true,
  captionMode: 'below',
  boardTheme: 'dark',
  showWatermark: true,
});

const defaultTiers = (): TierRow[] => [
  { id: 'tier-s', label: 'S', color: '#EF4444', textColorMode: 'auto' },
  { id: 'tier-a', label: 'A', color: '#F97316', textColorMode: 'auto' },
  { id: 'tier-b', label: 'B', color: '#F59E0B', textColorMode: 'auto' },
  { id: 'tier-c', label: 'C', color: '#84CC16', textColorMode: 'auto' },
  { id: 'tier-d', label: 'D', color: '#3B82F6', textColorMode: 'auto' },
];

interface SeedTemplateDef {
  slug: string;
  authorName: string;
  title: string;
  description: string;
  category: string;
  tags: string[];
  coverUrl: string;
  startMode: 'empty' | 'pre_ranked';
  boardConfig: BoardConfig;
  tiers: TierRow[];
  items: TierItem[];
  initialPlacements: PlacementsMap;
  useCount: number;
}

const SEED_TEMPLATES: SeedTemplateDef[] = [
  {
    slug: 'specialty-coffee-drinks',
    authorName: 'Roastery Guild',
    title: 'Specialty Coffee & Cafe Drinks',
    description:
      'Rank espresso classics, slow-bar pour overs, and cold cafe signatures from daily ritual staples to occasional treats.',
    category: 'Food & Drink',
    tags: ['coffee', 'espresso', 'matcha', 'cafe'],
    coverUrl: '/src/assets/images/item_espresso_cortado_1796917236125.jpg',
    startMode: 'empty',
    boardConfig: defaultBoardConfig(
      'Specialty Coffee & Cafe Drinks',
      'Ranked from daily obsession to skip',
    ),
    tiers: defaultTiers(),
    items: [
      {
        id: 'coffee-cortado',
        name: 'Cortado',
        kind: 'image',
        imageUrl: '/src/assets/images/item_espresso_cortado_1796917236125.jpg',
        note: 'Equal parts double espresso and silky microfoam.',
      },
      {
        id: 'coffee-pourover',
        name: 'V60 Pour Over',
        kind: 'image',
        imageUrl: '/src/assets/images/item_pour_over_1796917236250.jpg',
        note: 'Single-origin filter clarity with bright acidity.',
      },
      {
        id: 'coffee-matcha',
        name: 'Iced Matcha Latte',
        kind: 'image',
        imageUrl: '/src/assets/images/item_matcha_latte_1796917236076.jpg',
        note: 'Ceremonial Uji matcha whisked over oat milk.',
      },
      {
        id: 'coffee-flatwhite',
        name: 'Flat White',
        kind: 'text',
        bgColor: '#7C2D12',
        textColor: '#FEF3C7',
        note: 'Velvety microfoam over double ristretto.',
      },
      {
        id: 'coffee-tonic',
        name: 'Espresso Tonic',
        kind: 'text',
        bgColor: '#134E4A',
        textColor: '#CCFBF1',
        note: 'Crisp citrus tonic water topped with chilled espresso.',
      },
      {
        id: 'coffee-affogato',
        name: 'Affogato',
        kind: 'text',
        bgColor: '#713F12',
        textColor: '#FEF9C3',
        note: 'Vanilla bean gelato drowned in hot espresso.',
      },
      {
        id: 'coffee-coldbrew',
        name: 'Nitro Cold Brew',
        kind: 'text',
        bgColor: '#1E293B',
        textColor: '#F8FAFC',
        note: 'Cascading creamy nitrogen-infused cold extraction.',
      },
      {
        id: 'coffee-americano',
        name: 'Americano',
        kind: 'text',
        bgColor: '#334155',
        textColor: '#E2E8F0',
        note: 'Clean espresso diluted over hot or iced water.',
      },
    ],
    initialPlacements: {
      'tier-s': [],
      'tier-a': [],
      'tier-b': [],
      'tier-c': [],
      'tier-d': [],
      bench: [
        'coffee-cortado',
        'coffee-pourover',
        'coffee-matcha',
        'coffee-flatwhite',
        'coffee-tonic',
        'coffee-affogato',
        'coffee-coldbrew',
        'coffee-americano',
      ],
    },
    useCount: 142,
  },
  {
    slug: 'regional-ramen-bowls',
    authorName: 'Noodle Atlas',
    title: 'Regional Ramen & Noodle Bowls',
    description:
      'Compare rich pork bone broths, crisp shio clear soups, miso winter bowls, and dipping tsukemen styles.',
    category: 'Food & Drink',
    tags: ['ramen', 'japanese', 'noodles', 'broth'],
    coverUrl: '/src/assets/images/item_ramen_tonkotsu_1796917236674.jpg',
    startMode: 'empty',
    boardConfig: defaultBoardConfig(
      'Regional Ramen & Noodle Bowls',
      'Broth depth, noodle bite, and toppings',
    ),
    tiers: defaultTiers(),
    items: [
      {
        id: 'ramen-tonkotsu',
        name: 'Hakata Tonkotsu',
        kind: 'image',
        imageUrl: '/src/assets/images/item_ramen_tonkotsu_1796917236674.jpg',
        note: '18-hour emulsified pork bone broth with thin straight noodles.',
      },
      {
        id: 'ramen-miso',
        name: 'Sapporo Miso',
        kind: 'text',
        bgColor: '#7C2D12',
        textColor: '#FFEDD5',
        note: 'Wok-seared fermented miso, sweet corn, and butter.',
      },
      {
        id: 'ramen-shoyu',
        name: 'Tokyo Shoyu',
        kind: 'text',
        bgColor: '#334155',
        textColor: '#F8FAFC',
        note: 'Soy tare with clear chicken and dashi double soup.',
      },
      {
        id: 'ramen-tsukemen',
        name: 'Gyokai Tsukemen',
        kind: 'text',
        bgColor: '#1E3A8A',
        textColor: '#DBEAFE',
        note: 'Thick chilled noodles dipped in concentrated pork-fish broth.',
      },
      {
        id: 'ramen-shio',
        name: 'Hakodate Shio',
        kind: 'text',
        bgColor: '#134E4A',
        textColor: '#CCFBF1',
        note: 'Delicate sea-salt broth showcasing pure aromatics.',
      },
      {
        id: 'ramen-tantan',
        name: 'Tantanmen',
        kind: 'text',
        bgColor: '#831843',
        textColor: '#FCE7F3',
        note: 'Toasted sesame paste and chili oil warmth.',
      },
    ],
    initialPlacements: {
      'tier-s': [],
      'tier-a': [],
      'tier-b': [],
      'tier-c': [],
      'tier-d': [],
      bench: [
        'ramen-tonkotsu',
        'ramen-miso',
        'ramen-shoyu',
        'ramen-tsukemen',
        'ramen-shio',
        'ramen-tantan',
      ],
    },
    useCount: 98,
  },
  {
    slug: 'desk-synth-studio-gear',
    authorName: 'Patchbay Collective',
    title: 'Hardware Synths & Desk Gear',
    description:
      'Rate tactile desktop synthesizers, samplers, and custom desk instruments by workflow joy and sonic character.',
    category: 'Tech & Gear',
    tags: ['synthesizers', 'audio', 'desk-setup', 'hardware'],
    coverUrl: '/src/assets/images/item_synth_analog_1796917237294.jpg',
    startMode: 'empty',
    boardConfig: defaultBoardConfig(
      'Hardware Synths & Desk Gear',
      'Tactile workflow & timeless sound',
    ),
    tiers: defaultTiers(),
    items: [
      {
        id: 'gear-analog-synth',
        name: 'Analog Poly Synth',
        kind: 'image',
        imageUrl: '/src/assets/images/item_synth_analog_1796917237294.jpg',
        note: 'Knob-per-function analog oscillators and resonant filter.',
      },
      {
        id: 'gear-mech-board',
        name: 'Custom 65% Keyboard',
        kind: 'image',
        imageUrl: '/src/assets/images/item_mech_keyboard_1796917237370.jpg',
        note: 'Gasket-mounted anodized aluminum chassis.',
      },
      {
        id: 'gear-digitakt',
        name: 'Elektron Digitakt',
        kind: 'text',
        bgColor: '#1E293B',
        textColor: '#F8FAFC',
        note: 'Parameter-lock drum computer and sampler.',
      },
      {
        id: 'gear-op1',
        name: 'OP-1 Field',
        kind: 'text',
        bgColor: '#312E81',
        textColor: '#E0E7FF',
        note: 'Ultra-portable 4-track tape workstation.',
      },
      {
        id: 'gear-sm7b',
        name: 'Dynamic Studio Mic',
        kind: 'text',
        bgColor: '#14532D',
        textColor: '#DCFCE7',
        note: 'Broadcast vocal staple with smooth midrange.',
      },
      {
        id: 'gear-monitors',
        name: 'Nearfield Monitors',
        kind: 'text',
        bgColor: '#581C87',
        textColor: '#F3E8FF',
        note: 'Accurate room-calibrated studio reference speakers.',
      },
    ],
    initialPlacements: {
      'tier-s': [],
      'tier-a': [],
      'tier-b': [],
      'tier-c': [],
      'tier-d': [],
      bench: [
        'gear-analog-synth',
        'gear-mech-board',
        'gear-digitakt',
        'gear-op1',
        'gear-sm7b',
        'gear-monitors',
      ],
    },
    useCount: 76,
  },
  {
    slug: 'mech-keyboard-switches',
    authorName: 'Keycap Lab',
    title: 'Mechanical Keyboard Switches',
    description:
      'Starter layout pre-ranked by community tactile and linear favorites — remix or rearrange freely.',
    category: 'Tech & Gear',
    tags: ['keyboards', 'switches', 'tactile', 'linear'],
    coverUrl: '/src/assets/images/item_mech_keyboard_1796917237370.jpg',
    startMode: 'pre_ranked',
    boardConfig: defaultBoardConfig(
      'Mechanical Keyboard Switches',
      'Pre-ranked starter layout — drag to customize',
    ),
    tiers: defaultTiers(),
    items: [
      {
        id: 'sw-custom65',
        name: '65% Aluminum Kit',
        kind: 'image',
        imageUrl: '/src/assets/images/item_mech_keyboard_1796917237370.jpg',
        note: 'Baseline reference build with PBT keycaps.',
      },
      {
        id: 'sw-boba',
        name: 'Boba U4T 62g',
        kind: 'text',
        bgColor: '#713F12',
        textColor: '#FEF3C7',
        note: 'Deep thocky tactile bump with zero pre-travel.',
      },
      {
        id: 'sw-oilking',
        name: 'Gateron Oil King',
        kind: 'text',
        bgColor: '#1E293B',
        textColor: '#F8FAFC',
        note: 'Factory-lubed smooth dark linear.',
      },
      {
        id: 'sw-topre',
        name: 'Topre 45g Electro-Cap',
        kind: 'text',
        bgColor: '#1E3A8A',
        textColor: '#DBEAFE',
        note: 'Cushioned rubber dome tactile thock.',
      },
      {
        id: 'sw-holypanda',
        name: 'Holy Panda',
        kind: 'text',
        bgColor: '#7C2D12',
        textColor: '#FFEDD5',
        note: 'Classic crisp rounded tactile snap.',
      },
      {
        id: 'sw-boxjade',
        name: 'Kailh Box Jade',
        kind: 'text',
        bgColor: '#14532D',
        textColor: '#DCFCE7',
        note: 'Thick click-bar sharp acoustic feedback.',
      },
    ],
    initialPlacements: {
      'tier-s': ['sw-boba', 'sw-topre'],
      'tier-a': ['sw-oilking', 'sw-custom65'],
      'tier-b': ['sw-holypanda'],
      'tier-c': ['sw-boxjade'],
      'tier-d': [],
      bench: [],
    },
    useCount: 64,
  },
];

let seedPromise: Promise<void> | null = null;

export async function ensureSeedTemplates(): Promise<void> {
  if (!hasDatabaseConfig()) return;
  if (!seedPromise) {
    seedPromise = (async () => {
      try {
        await ensureSchema();
        const [{ total }] = await db.select({ total: count() }).from(templates);
        if (total > 0) return;

        for (const tpl of SEED_TEMPLATES) {
          const inserted = await db
            .insert(templates)
            .values({
              slug: tpl.slug,
              authorId: null,
              authorName: tpl.authorName,
              title: tpl.title,
              description: tpl.description,
              category: tpl.category,
              tags: tpl.tags,
              coverUrl: tpl.coverUrl,
              startMode: tpl.startMode,
              boardConfig: tpl.boardConfig,
              tiersJson: tpl.tiers,
              itemsJson: tpl.items,
              initialPlacementsJson: tpl.initialPlacements,
              useCount: tpl.useCount,
              isPublic: true,
            })
            .onConflictDoNothing()
            .returning();

          const created = inserted[0];
          if (created) {
            // Seed 3 sample consensus rankings for the first template so Community Average is meaningful immediately
            const samplePlacements: PlacementsMap[] =
              tpl.slug === 'specialty-coffee-drinks'
                ? [
                    {
                      'tier-s': ['coffee-cortado', 'coffee-pourover'],
                      'tier-a': ['coffee-flatwhite', 'coffee-matcha'],
                      'tier-b': ['coffee-coldbrew', 'coffee-affogato'],
                      'tier-c': ['coffee-tonic'],
                      'tier-d': ['coffee-americano'],
                      bench: [],
                    },
                    {
                      'tier-s': ['coffee-pourover', 'coffee-flatwhite'],
                      'tier-a': ['coffee-cortado', 'coffee-tonic'],
                      'tier-b': ['coffee-matcha'],
                      'tier-c': ['coffee-coldbrew', 'coffee-affogato'],
                      'tier-d': ['coffee-americano'],
                      bench: [],
                    },
                    {
                      'tier-s': ['coffee-matcha', 'coffee-cortado'],
                      'tier-a': ['coffee-pourover', 'coffee-affogato'],
                      'tier-b': ['coffee-flatwhite', 'coffee-coldbrew'],
                      'tier-c': ['coffee-americano'],
                      'tier-d': ['coffee-tonic'],
                      bench: [],
                    },
                  ]
                : [
                    {
                      'tier-s': tpl.items.slice(0, 2).map((i) => i.id),
                      'tier-a': tpl.items.slice(2, 4).map((i) => i.id),
                      'tier-b': tpl.items.slice(4).map((i) => i.id),
                      'tier-c': [],
                      'tier-d': [],
                      bench: [],
                    },
                  ];

            for (const placements of samplePlacements) {
              await db.insert(rankings).values({
                shareId: crypto.randomBytes(5).toString('hex'),
                userId: null,
                templateId: created.id,
                templateSlug: created.slug,
                title: `${created.title} — Community Pick`,
                subtitle: 'Sample ranking',
                boardConfig: created.boardConfig,
                tiersJson: created.tiersJson,
                itemsJson: created.itemsJson,
                placementsJson: placements,
                isPublic: true,
              });
            }
          }
        }
      } catch (error) {
        console.error('Seed templates error:', error);
        seedPromise = null;
      }
    })();
  }
  return seedPromise;
}

function toPublicFallback(tpl: SeedTemplateDef, idx: number): PublicTemplate {
  const nowIso = new Date().toISOString();
  return {
    id: idx + 1,
    slug: tpl.slug,
    authorId: null,
    authorName: tpl.authorName,
    title: tpl.title,
    description: tpl.description,
    category: tpl.category,
    tags: tpl.tags,
    coverUrl: tpl.coverUrl,
    startMode: tpl.startMode,
    boardConfig: tpl.boardConfig,
    tiers: tpl.tiers,
    items: tpl.items,
    initialPlacements: tpl.initialPlacements,
    useCount: tpl.useCount,
    isPublic: true,
    createdAt: nowIso,
    updatedAt: nowIso,
    isOwner: false,
  };
}

export function getFallbackPublicTemplates(params: {
  q?: string;
  category?: string;
  sort?: string;
}): PublicTemplate[] {
  const list = SEED_TEMPLATES.map((tpl, idx) => toPublicFallback(tpl, idx)).filter((tpl) => {
    if (params.category && params.category !== 'All' && tpl.category !== params.category) {
      return false;
    }
    if (params.q && params.q.trim()) {
      const needle = params.q.trim().toLowerCase();
      return (
        tpl.title.toLowerCase().includes(needle) ||
        tpl.description.toLowerCase().includes(needle) ||
        tpl.category.toLowerCase().includes(needle)
      );
    }
    return true;
  });

  if (params.sort === 'newest') {
    return [...list].reverse();
  }
  return [...list].sort((a, b) => b.useCount - a.useCount);
}

export function getFallbackTemplateBySlug(slug: string): PublicTemplate | null {
  const idx = SEED_TEMPLATES.findIndex((t) => t.slug === slug);
  if (idx === -1) return null;
  return toPublicFallback(SEED_TEMPLATES[idx], idx);
}

export function getFallbackTemplateConsensus(slug: string): {
  sampleSize: number;
  items: Record<string, ConsensusItemStat>;
} {
  const tpl = SEED_TEMPLATES.find((t) => t.slug === slug);
  if (!tpl) return { sampleSize: 0, items: {} };
  const items: Record<string, ConsensusItemStat> = {};
  const denom = Math.max(tpl.tiers.length - 1, 1);
  tpl.items.forEach((item, idx) => {
    const tierIdx = Math.min(Math.floor(idx / 2), tpl.tiers.length - 1);
    const tier = tpl.tiers[tierIdx] ?? tpl.tiers[0];
    items[item.id] = {
      itemId: item.id,
      totalVotes: 3,
      averageScore: Math.round(((denom - tierIdx) / denom) * 100),
      topTierId: tier.id,
      topTierLabel: tier.label,
      topTierColor: tier.color,
      distribution: { [tier.id]: 3 },
    };
  });
  return { sampleSize: 3, items };
}
