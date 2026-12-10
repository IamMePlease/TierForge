import { BarChart3, X } from 'lucide-react';
import type { ConsensusItemStat, TierItem, TierRow } from '../types/tier.ts';

interface ConsensusModalProps {
  open: boolean;
  sampleSize: number;
  consensusItems: Record<string, ConsensusItemStat>;
  items: Record<string, TierItem>;
  tiers: TierRow[];
  showOverlayOnBoard: boolean;
  onToggleOverlay: (next: boolean) => void;
  onClose: () => void;
}

export function ConsensusModal({
  open,
  sampleSize,
  consensusItems,
  items,
  tiers,
  showOverlayOnBoard,
  onToggleOverlay,
  onClose,
}: ConsensusModalProps) {
  if (!open) return null;

  const sorted = Object.values(consensusItems).sort((a, b) => b.averageScore - a.averageScore);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl rounded-2xl bg-slate-900 border border-slate-800 text-slate-100 shadow-2xl overflow-hidden flex flex-col max-h-[85vh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800">
          <div className="flex items-center gap-2.5">
            <BarChart3 className="w-5 h-5 text-amber-400" />
            <div>
              <h2 className="text-base font-display font-semibold">Community Consensus</h2>
              <p className="text-xs text-slate-400 tabular-nums">
                Aggregated from {sampleSize} public ranking{sampleSize === 1 ? '' : 's'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={showOverlayOnBoard}
                onChange={(e) => onToggleOverlay(e.target.checked)}
                className="accent-amber-500"
              />
              Show badges on board
            </label>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close consensus modal"
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-3">
          {sorted.length === 0 ? (
            <div className="py-12 text-center space-y-2">
              <p className="text-sm font-medium text-slate-300">No community rankings recorded yet</p>
              <p className="text-xs text-slate-500">
                Save or share a ranking of this template to contribute to the community consensus.
              </p>
            </div>
          ) : (
            sorted.map((stat) => {
              const item = items[stat.itemId];
              if (!item) return null;
              return (
                <div
                  key={stat.itemId}
                  className="p-3 rounded-xl border border-slate-800 bg-slate-950/60 flex items-center justify-between gap-4"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2.5">
                      <span
                        style={{ backgroundColor: stat.topTierColor }}
                        className="w-7 h-7 rounded-md flex items-center justify-center text-xs font-bold text-slate-950 shrink-0"
                      >
                        {stat.topTierLabel.slice(0, 3)}
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-white truncate">{item.name}</p>
                        <p className="text-xs text-slate-400 tabular-nums">
                          Most placed in {stat.topTierLabel} · {stat.totalVotes} votes
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Mini Tier Distribution */}
                  <div className="hidden sm:flex items-center gap-1.5">
                    {tiers.slice(0, 6).map((t) => {
                      const count = stat.distribution[t.id] ?? 0;
                      return (
                        <div
                          key={t.id}
                          className="text-center w-10 py-1 rounded bg-slate-900 border border-slate-800"
                          title={`${t.label}: ${count}`}
                        >
                          <div className="text-[10px] text-slate-400 truncate px-0.5">{t.label}</div>
                          <div className="text-xs font-mono font-semibold text-slate-200 tabular-nums">
                            {count}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="text-right shrink-0">
                    <span className="text-sm font-mono font-semibold text-amber-400 tabular-nums">
                      {stat.averageScore}
                    </span>
                    <span className="text-[11px] text-slate-500 block">avg score</span>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
