import crypto from 'node:crypto';
import { and, desc, eq, ilike, or, sql } from 'drizzle-orm';
import { db } from './index.ts';
import { rankings, templates, uploadedAssets, users } from './schema.ts';
import type {
  BoardConfig,
  ConsensusItemStat,
  PlacementsMap,
  PublicTemplate,
  SavedRankingRecord,
  StartMode,
  TierItem,
  TierRow,
} from '../types/tier.ts';

function mapTemplateRow(
  row: typeof templates.$inferSelect,
  currentUserId?: number | null,
): PublicTemplate {
  return {
    id: row.id,
    slug: row.slug,
    authorId: row.authorId,
    authorName: row.authorName,
    title: row.title,
    description: row.description,
    category: row.category,
    tags: Array.isArray(row.tags) ? row.tags : [],
    coverUrl: row.coverUrl,
    startMode: (row.startMode === 'pre_ranked' ? 'pre_ranked' : 'empty') as StartMode,
    boardConfig: row.boardConfig,
    tiers: row.tiersJson,
    items: row.itemsJson,
    initialPlacements: row.initialPlacementsJson,
    useCount: row.useCount,
    isPublic: row.isPublic,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    isOwner: Boolean(currentUserId && row.authorId === currentUserId),
  };
}

function mapRankingRow(row: typeof rankings.$inferSelect): SavedRankingRecord {
  return {
    id: row.id,
    shareId: row.shareId,
    userId: row.userId,
    templateId: row.templateId,
    templateSlug: row.templateSlug,
    title: row.title,
    subtitle: row.subtitle,
    boardConfig: row.boardConfig,
    tiers: row.tiersJson,
    items: row.itemsJson,
    placements: row.placementsJson,
    isPublic: row.isPublic,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function slugifyTitle(title: string): string {
  const base = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  const suffix = crypto.randomBytes(3).toString('hex');
  return `${base || 'tier-template'}-${suffix}`;
}

export async function listTemplates(params: {
  q?: string;
  category?: string;
  sort?: string;
  mineUserId?: number | null;
  currentUserId?: number | null;
}): Promise<PublicTemplate[]> {
  try {
    const conditions = [];
    if (params.mineUserId) {
      conditions.push(eq(templates.authorId, params.mineUserId));
    } else {
      conditions.push(eq(templates.isPublic, true));
    }
    if (params.category && params.category !== 'All') {
      conditions.push(eq(templates.category, params.category));
    }
    if (params.q && params.q.trim()) {
      const pattern = `%${params.q.trim()}%`;
      conditions.push(
        or(
          ilike(templates.title, pattern),
          ilike(templates.description, pattern),
          ilike(templates.category, pattern),
        )!,
      );
    }

    const orderBy =
      params.sort === 'newest'
        ? desc(templates.createdAt)
        : desc(templates.useCount);

    const rows = await db
      .select()
      .from(templates)
      .where(and(...conditions))
      .orderBy(orderBy, desc(templates.id))
      .limit(60);

    return rows.map((r) => mapTemplateRow(r, params.currentUserId));
  } catch (error) {
    console.error('Failed to list templates:', error);
    throw new Error('Failed to load templates.', { cause: error });
  }
}

export async function getTemplateBySlug(
  slug: string,
  currentUserId?: number | null,
): Promise<PublicTemplate | null> {
  try {
    const rows = await db
      .select()
      .from(templates)
      .where(eq(templates.slug, slug))
      .limit(1);
    const row = rows[0];
    if (!row) return null;
    if (!row.isPublic && row.authorId !== currentUserId) {
      return null;
    }
    return mapTemplateRow(row, currentUserId);
  } catch (error) {
    console.error('Failed to get template:', error);
    throw new Error('Failed to load template.', { cause: error });
  }
}

export async function createTemplateRecord(input: {
  authorId: number;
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
  isPublic: boolean;
}): Promise<PublicTemplate> {
  try {
    const slug = slugifyTitle(input.title);
    const inserted = await db
      .insert(templates)
      .values({
        slug,
        authorId: input.authorId,
        authorName: input.authorName,
        title: input.title,
        description: input.description,
        category: input.category,
        tags: input.tags,
        coverUrl: input.coverUrl,
        startMode: input.startMode,
        boardConfig: input.boardConfig,
        tiersJson: input.tiers,
        itemsJson: input.items,
        initialPlacementsJson: input.initialPlacements,
        isPublic: input.isPublic,
        useCount: 1,
      })
      .returning();
    return mapTemplateRow(inserted[0], input.authorId);
  } catch (error) {
    console.error('Failed to create template:', error);
    throw new Error('Failed to publish template.', { cause: error });
  }
}

export async function updateTemplateRecord(
  slug: string,
  authorId: number,
  patch: Partial<{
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
    isPublic: boolean;
  }>,
): Promise<PublicTemplate | 'not_found' | 'forbidden'> {
  try {
    const existingRows = await db
      .select()
      .from(templates)
      .where(eq(templates.slug, slug))
      .limit(1);
    const existing = existingRows[0];
    if (!existing) return 'not_found';
    if (existing.authorId !== authorId) return 'forbidden';

    const updated = await db
      .update(templates)
      .set({
        ...(patch.title !== undefined ? { title: patch.title } : {}),
        ...(patch.description !== undefined ? { description: patch.description } : {}),
        ...(patch.category !== undefined ? { category: patch.category } : {}),
        ...(patch.tags !== undefined ? { tags: patch.tags } : {}),
        ...(patch.coverUrl !== undefined ? { coverUrl: patch.coverUrl } : {}),
        ...(patch.startMode !== undefined ? { startMode: patch.startMode } : {}),
        ...(patch.boardConfig !== undefined ? { boardConfig: patch.boardConfig } : {}),
        ...(patch.tiers !== undefined ? { tiersJson: patch.tiers } : {}),
        ...(patch.items !== undefined ? { itemsJson: patch.items } : {}),
        ...(patch.initialPlacements !== undefined
          ? { initialPlacementsJson: patch.initialPlacements }
          : {}),
        ...(patch.isPublic !== undefined ? { isPublic: patch.isPublic } : {}),
        updatedAt: new Date(),
      })
      .where(eq(templates.id, existing.id))
      .returning();

    return mapTemplateRow(updated[0], authorId);
  } catch (error) {
    console.error('Failed to update template:', error);
    throw new Error('Failed to update template.', { cause: error });
  }
}

export async function deleteTemplateRecord(
  slug: string,
  authorId: number,
): Promise<'deleted' | 'not_found' | 'forbidden'> {
  try {
    const existingRows = await db
      .select()
      .from(templates)
      .where(eq(templates.slug, slug))
      .limit(1);
    const existing = existingRows[0];
    if (!existing) return 'not_found';
    if (existing.authorId !== authorId) return 'forbidden';

    await db.delete(templates).where(eq(templates.id, existing.id));
    return 'deleted';
  } catch (error) {
    console.error('Failed to delete template:', error);
    throw new Error('Failed to delete template.', { cause: error });
  }
}

export async function incrementTemplateUseCount(slug: string): Promise<void> {
  try {
    await db
      .update(templates)
      .set({ useCount: sql`${templates.useCount} + 1` })
      .where(eq(templates.slug, slug));
  } catch (error) {
    console.error('Failed to increment template use count:', error);
  }
}

export async function createRankingRecord(input: {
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
}): Promise<SavedRankingRecord> {
  try {
    const shareId = crypto.randomBytes(5).toString('hex');
    const inserted = await db
      .insert(rankings)
      .values({
        shareId,
        userId: input.userId,
        templateId: input.templateId,
        templateSlug: input.templateSlug,
        title: input.title,
        subtitle: input.subtitle,
        boardConfig: input.boardConfig,
        tiersJson: input.tiers,
        itemsJson: input.items,
        placementsJson: input.placements,
        isPublic: input.isPublic,
      })
      .returning();
    return mapRankingRow(inserted[0]);
  } catch (error) {
    console.error('Failed to create ranking:', error);
    throw new Error('Failed to save ranking.', { cause: error });
  }
}

export async function updateRankingRecord(
  shareId: string,
  userId: number,
  patch: {
    title?: string;
    subtitle?: string;
    boardConfig?: BoardConfig;
    tiers?: TierRow[];
    items?: TierItem[];
    placements?: PlacementsMap;
    isPublic?: boolean;
  },
): Promise<SavedRankingRecord | 'not_found' | 'forbidden'> {
  try {
    const rows = await db
      .select()
      .from(rankings)
      .where(eq(rankings.shareId, shareId))
      .limit(1);
    const existing = rows[0];
    if (!existing) return 'not_found';
    if (existing.userId !== userId) return 'forbidden';

    const updated = await db
      .update(rankings)
      .set({
        ...(patch.title !== undefined ? { title: patch.title } : {}),
        ...(patch.subtitle !== undefined ? { subtitle: patch.subtitle } : {}),
        ...(patch.boardConfig !== undefined ? { boardConfig: patch.boardConfig } : {}),
        ...(patch.tiers !== undefined ? { tiersJson: patch.tiers } : {}),
        ...(patch.items !== undefined ? { itemsJson: patch.items } : {}),
        ...(patch.placements !== undefined ? { placementsJson: patch.placements } : {}),
        ...(patch.isPublic !== undefined ? { isPublic: patch.isPublic } : {}),
        updatedAt: new Date(),
      })
      .where(eq(rankings.id, existing.id))
      .returning();
    return mapRankingRow(updated[0]);
  } catch (error) {
    console.error('Failed to update ranking:', error);
    throw new Error('Failed to update ranking.', { cause: error });
  }
}

export async function getRankingByShareId(
  shareId: string,
  currentUserId?: number | null,
): Promise<SavedRankingRecord | null> {
  try {
    const rows = await db
      .select()
      .from(rankings)
      .where(eq(rankings.shareId, shareId))
      .limit(1);
    const row = rows[0];
    if (!row) return null;
    if (!row.isPublic && row.userId !== currentUserId) return null;
    return mapRankingRow(row);
  } catch (error) {
    console.error('Failed to load ranking:', error);
    throw new Error('Failed to load shared ranking.', { cause: error });
  }
}

export async function listUserRankings(userId: number): Promise<SavedRankingRecord[]> {
  try {
    const rows = await db
      .select()
      .from(rankings)
      .where(eq(rankings.userId, userId))
      .orderBy(desc(rankings.updatedAt))
      .limit(100);
    return rows.map(mapRankingRow);
  } catch (error) {
    console.error('Failed to list user rankings:', error);
    throw new Error('Failed to list saved rankings.', { cause: error });
  }
}

export async function deleteUserRanking(
  shareId: string,
  userId: number,
): Promise<'deleted' | 'not_found' | 'forbidden'> {
  try {
    const rows = await db
      .select()
      .from(rankings)
      .where(eq(rankings.shareId, shareId))
      .limit(1);
    const existing = rows[0];
    if (!existing) return 'not_found';
    if (existing.userId !== userId) return 'forbidden';

    await db.delete(rankings).where(eq(rankings.id, existing.id));
    return 'deleted';
  } catch (error) {
    console.error('Failed to delete ranking:', error);
    throw new Error('Failed to delete ranking.', { cause: error });
  }
}

export async function getTemplateConsensus(slug: string): Promise<{
  sampleSize: number;
  items: Record<string, ConsensusItemStat>;
}> {
  try {
    const tplRows = await db
      .select()
      .from(templates)
      .where(eq(templates.slug, slug))
      .limit(1);
    const tpl = tplRows[0];
    if (!tpl) {
      return { sampleSize: 0, items: {} };
    }

    const rankingRows = await db
      .select()
      .from(rankings)
      .where(
        and(
          eq(rankings.isPublic, true),
          or(eq(rankings.templateId, tpl.id), eq(rankings.templateSlug, slug)),
        ),
      )
      .limit(500);

    const templateTiers = tpl.tiersJson;
    const tierCount = Math.max(templateTiers.length, 1);

    const statsMap: Record<
      string,
      {
        votes: number;
        scoreSum: number;
        distribution: Record<string, number>;
      }
    > = {};

    for (const r of rankingRows) {
      const tiersForRanking = r.tiersJson.length > 0 ? r.tiersJson : templateTiers;
      const denom = Math.max(tiersForRanking.length - 1, 1);

      tiersForRanking.forEach((tier, idx) => {
        const itemIds = r.placementsJson[tier.id] ?? [];
        const score = tiersForRanking.length === 1 ? 100 : Math.round(((denom - idx) / denom) * 100);
        // Map onto template tier by index if custom tier IDs were used
        const canonicalTier = templateTiers[Math.min(idx, tierCount - 1)] ?? tier;

        for (const itemId of itemIds) {
          if (!statsMap[itemId]) {
            statsMap[itemId] = { votes: 0, scoreSum: 0, distribution: {} };
          }
          statsMap[itemId].votes += 1;
          statsMap[itemId].scoreSum += score;
          statsMap[itemId].distribution[canonicalTier.id] =
            (statsMap[itemId].distribution[canonicalTier.id] ?? 0) + 1;
        }
      });
    }

    const result: Record<string, ConsensusItemStat> = {};
    for (const [itemId, acc] of Object.entries(statsMap)) {
      let bestTierId = templateTiers[0]?.id ?? 'tier-s';
      let bestCount = -1;
      for (const [tid, c] of Object.entries(acc.distribution)) {
        if (c > bestCount) {
          bestCount = c;
          bestTierId = tid;
        }
      }
      const bestTier = templateTiers.find((t) => t.id === bestTierId) ?? templateTiers[0];
      result[itemId] = {
        itemId,
        totalVotes: acc.votes,
        averageScore: Math.round(acc.scoreSum / Math.max(acc.votes, 1)),
        topTierId: bestTierId,
        topTierLabel: bestTier?.label ?? 'S',
        topTierColor: bestTier?.color ?? '#EF4444',
        distribution: acc.distribution,
      };
    }

    return { sampleSize: rankingRows.length, items: result };
  } catch (error) {
    console.error('Failed to compute consensus:', error);
    throw new Error('Failed to compute community consensus.', { cause: error });
  }
}

export async function saveUploadedAsset(input: {
  userId: number | null;
  filename: string;
  mimeType: string;
  dataBase64: string;
  byteSize: number;
}): Promise<string> {
  try {
    const id = crypto.randomBytes(10).toString('hex');
    await db.insert(uploadedAssets).values({
      id,
      userId: input.userId,
      filename: input.filename,
      mimeType: input.mimeType,
      byteSize: input.byteSize,
      dataBase64: input.dataBase64,
    });
    return id;
  } catch (error) {
    console.error('Failed to store uploaded asset:', error);
    throw new Error('Failed to upload image.', { cause: error });
  }
}

export async function getUploadedAsset(id: string) {
  try {
    const rows = await db
      .select()
      .from(uploadedAssets)
      .where(eq(uploadedAssets.id, id))
      .limit(1);
    return rows[0] ?? null;
  } catch (error) {
    console.error('Failed to fetch uploaded asset:', error);
    throw new Error('Failed to load image.', { cause: error });
  }
}

export async function getDbUserRecord(uid: string) {
  const rows = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
  return rows[0] ?? null;
}
