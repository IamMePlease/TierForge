import LZString from 'lz-string';
import type { LocalGuestRanking, TierBoardState } from '../types/tier.ts';

const STORAGE_KEY = 'tierforge_browser_rankings_v1';

export function countBoardStats(state: TierBoardState): {
  itemCount: number;
  rankedCount: number;
} {
  const itemCount = Object.keys(state.items).length;
  const benchCount = (state.placements.bench ?? []).length;
  return {
    itemCount,
    rankedCount: Math.max(0, itemCount - benchCount),
  };
}

export function listLocalRankings(): LocalGuestRanking[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0));
  } catch {
    return [];
  }
}

export function getLocalRanking(localKey: string): LocalGuestRanking | null {
  const all = listLocalRankings();
  return all.find((r) => r.localKey === localKey) ?? null;
}

export function saveLocalRanking(params: {
  localKey: string;
  templateId: number | null;
  templateSlug: string | null;
  state: TierBoardState;
}): LocalGuestRanking {
  const stats = countBoardStats(params.state);
  const record: LocalGuestRanking = {
    localKey: params.localKey,
    templateId: params.templateId,
    templateSlug: params.templateSlug,
    title: params.state.boardConfig.title || 'Untitled Tier List',
    updatedAt: Date.now(),
    state: params.state,
    itemCount: stats.itemCount,
    rankedCount: stats.rankedCount,
  };

  try {
    const existing = listLocalRankings().filter((r) => r.localKey !== params.localKey);
    const next = [record, ...existing].slice(0, 40);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch (err) {
    console.warn('Could not save ranking to localStorage:', err);
  }
  return record;
}

export function deleteLocalRanking(localKey: string): void {
  try {
    const filtered = listLocalRankings().filter((r) => r.localKey !== localKey);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(filtered));
  } catch {
    // ignore storage failures
  }
}

export function exportRankingsJson(): string {
  const all = listLocalRankings();
  return JSON.stringify(
    {
      version: 1,
      exportedAt: new Date().toISOString(),
      rankings: all,
    },
    null,
    2,
  );
}

export function importRankingsJson(jsonText: string): number {
  const parsed = JSON.parse(jsonText);
  const incoming: LocalGuestRanking[] = Array.isArray(parsed)
    ? parsed
    : Array.isArray(parsed?.rankings)
      ? parsed.rankings
      : parsed?.state
        ? [
            {
              localKey: `imported-${Date.now()}`,
              templateId: parsed.templateId ?? null,
              templateSlug: parsed.templateSlug ?? null,
              title: parsed.title ?? parsed.state?.boardConfig?.title ?? 'Imported Ranking',
              updatedAt: Date.now(),
              state: parsed.state,
              ...countBoardStats(parsed.state),
            },
          ]
        : [];

  if (incoming.length === 0) {
    throw new Error('No valid rankings found in JSON file.');
  }

  const current = listLocalRankings();
  const byKey = new Map<string, LocalGuestRanking>();
  for (const r of current) {
    byKey.set(r.localKey, r);
  }
  let added = 0;
  for (const r of incoming) {
    if (r?.state?.tiers && r?.state?.items && r?.state?.placements) {
      const key = r.localKey || `imported-${Date.now()}-${added}`;
      byKey.set(key, {
        ...r,
        localKey: key,
        updatedAt: r.updatedAt || Date.now(),
        ...countBoardStats(r.state),
      });
      added += 1;
    }
  }
  localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify(Array.from(byKey.values()).sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 40)),
  );
  return added;
}

export function compressBoardToQueryParam(state: TierBoardState): string {
  return LZString.compressToEncodedURIComponent(JSON.stringify(state));
}

export function decompressBoardFromQueryParam(encoded: string): TierBoardState | null {
  try {
    const raw = LZString.decompressFromEncodedURIComponent(encoded);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed?.tiers || !parsed?.items || !parsed?.placements) return null;
    return parsed as TierBoardState;
  } catch {
    return null;
  }
}
