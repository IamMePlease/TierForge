import { useDroppable } from '@dnd-kit/core';
import { SortableContext, rectSortingStrategy } from '@dnd-kit/sortable';
import { ArrowDown, ArrowUp, Settings2 } from 'lucide-react';
import { getContrastTextColor } from '../lib/colorUtils.ts';
import type { BoardConfig, ConsensusItemStat, TierItem, TierRow } from '../types/tier.ts';
import { ItemTile } from './ItemTile.tsx';

interface TierRowViewProps {
  tier: TierRow;
  index: number;
  totalTiers: number;
  itemIds: string[];
  items: Record<string, TierItem>;
  config: BoardConfig;
  selectedItemId: string | null;
  readOnly?: boolean;
  consensusMap?: Record<string, ConsensusItemStat> | null;
  onSelectItemForMove?: (itemId: string) => void;
  onMoveSelectedToTier?: (tierId: string) => void;
  onEditItem?: (item: TierItem) => void;
  onEditTier?: (tier: TierRow) => void;
  onMoveTierUp?: (tierId: string) => void;
  onMoveTierDown?: (tierId: string) => void;
}

export function TierRowView({
  tier,
  index,
  totalTiers,
  itemIds,
  items,
  config,
  selectedItemId,
  readOnly = false,
  consensusMap,
  onSelectItemForMove,
  onMoveSelectedToTier,
  onEditItem,
  onEditTier,
  onMoveTierUp,
  onMoveTierDown,
}: TierRowViewProps) {
  const { setNodeRef, isOver } = useDroppable({
    id: tier.id,
    disabled: readOnly,
  });

  const textColor =
    tier.textColorMode === 'custom' && tier.customTextColor
      ? tier.customTextColor
      : getContrastTextColor(tier.color);

  const labelSizeClass =
    tier.label.length > 140
      ? 'text-xs leading-snug'
      : tier.label.length > 45
        ? 'text-sm leading-snug'
        : tier.label.length > 12
          ? 'text-base leading-tight'
          : 'text-xl sm:text-2xl leading-tight';

  const rowShellClass =
    config.boardTheme === 'light'
      ? 'bg-slate-100 border-slate-300'
      : config.boardTheme === 'black'
        ? 'bg-zinc-950 border-zinc-800'
        : 'bg-slate-900/90 border-slate-800';

  const canTapMove = !readOnly && Boolean(selectedItemId);

  return (
    <div
      className={`flex items-stretch border rounded-lg overflow-hidden transition-colors duration-150 ${rowShellClass} ${
        isOver ? 'ring-2 ring-amber-400 border-amber-400' : ''
      }`}
    >
      {/* Left Tier Label Column — dynamically expands vertically for up to 500 chars */}
      <div
        style={{ backgroundColor: tier.color, color: textColor }}
        className="group relative w-[88px] sm:w-[136px] shrink-0 flex flex-col items-center justify-center p-2.5 sm:p-3 text-center select-none border-r border-black/15"
      >
        <button
          type="button"
          disabled={readOnly}
          onClick={() => onEditTier?.(tier)}
          className={`w-full min-h-[56px] flex items-center justify-center font-display font-bold break-words whitespace-pre-wrap text-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80 rounded ${labelSizeClass} ${
            readOnly ? 'cursor-default' : 'cursor-pointer'
          }`}
          title={readOnly ? tier.label : 'Click to edit tier name, color, or actions'}
        >
          {tier.label || 'Tier'}
        </button>

        {!readOnly && (
          <div className="mt-1.5 flex items-center gap-0.5 opacity-80 sm:opacity-0 sm:group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
            <button
              type="button"
              disabled={index === 0}
              onClick={() => onMoveTierUp?.(tier.id)}
              aria-label={`Move ${tier.label} tier up`}
              className="p-1 rounded hover:bg-black/20 disabled:opacity-30"
            >
              <ArrowUp className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onEditTier?.(tier)}
              aria-label={`Customize ${tier.label} tier`}
              className="p-1 rounded hover:bg-black/20"
            >
              <Settings2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              disabled={index === totalTiers - 1}
              onClick={() => onMoveTierDown?.(tier.id)}
              aria-label={`Move ${tier.label} tier down`}
              className="p-1 rounded hover:bg-black/20 disabled:opacity-30"
            >
              <ArrowDown className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* Right Drop Container */}
      <div
        ref={setNodeRef}
        onClick={() => {
          if (canTapMove && onMoveSelectedToTier) {
            onMoveSelectedToTier(tier.id);
          }
        }}
        className={`flex-1 min-h-[84px] sm:min-h-[98px] p-2 sm:p-2.5 flex flex-wrap items-start content-start gap-2 transition-colors ${
          canTapMove
            ? 'cursor-pointer hover:bg-amber-500/10 ring-inset ring-1 ring-amber-500/30'
            : ''
        }`}
      >
        <SortableContext items={itemIds} strategy={rectSortingStrategy}>
          {itemIds.map((itemId) => {
            const item = items[itemId];
            if (!item) return null;
            return (
              <ItemTile
                key={item.id}
                item={item}
                config={config}
                isSelected={selectedItemId === item.id}
                readOnly={readOnly}
                consensus={consensusMap?.[item.id]}
                onSelectForMove={onSelectItemForMove}
                onEditItem={onEditItem}
              />
            );
          })}
        </SortableContext>

        {itemIds.length === 0 && (
          <div className="w-full min-h-[64px] flex items-center justify-center text-xs select-none pointer-events-none">
            <span
              className={
                canTapMove
                  ? 'text-amber-400 font-medium'
                  : config.boardTheme === 'light'
                    ? 'text-slate-400'
                    : 'text-slate-600'
              }
            >
              {canTapMove
                ? `Tap here to place selected item in ${tier.label.slice(0, 24)}`
                : readOnly
                  ? 'No items in this tier'
                  : 'Drop items here'}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
