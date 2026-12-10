import React, { useRef, useState } from 'react';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Pencil } from 'lucide-react';
import { getContrastTextColor, isSafeImageSrc } from '../lib/colorUtils.ts';
import type { BoardConfig, ConsensusItemStat, TierItem } from '../types/tier.ts';

interface ItemTileProps {
  item: TierItem;
  config: BoardConfig;
  isSelected: boolean;
  readOnly?: boolean;
  consensus?: ConsensusItemStat;
  onSelectForMove?: (itemId: string) => void;
  onEditItem?: (item: TierItem) => void;
}

export function getTileDimensions(config: BoardConfig): { widthClass: string; aspectClass: string } {
  const widthClass =
    config.tileSize === 'sm'
      ? 'w-[72px] sm:w-[82px]'
      : config.tileSize === 'lg'
        ? 'w-[108px] sm:w-[134px]'
        : 'w-[88px] sm:w-[106px]';

  const aspectClass =
    config.tileAspect === '3:4'
      ? 'aspect-[3/4]'
      : config.tileAspect === '4:3'
        ? 'aspect-[4/3]'
        : 'aspect-square';

  return { widthClass, aspectClass };
}

export function ItemTile({
  item,
  config,
  isSelected,
  readOnly = false,
  consensus,
  onSelectForMove,
  onEditItem,
}: ItemTileProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const longPressTimer = useRef<number | null>(null);
  const didLongPress = useRef(false);

  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: item.id,
    disabled: readOnly,
  });

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  const { widthClass, aspectClass } = getTileDimensions(config);
  const radiusClass = config.roundedTiles ? 'rounded-lg' : 'rounded-none';

  const isImageKind =
    item.kind === 'both' || item.kind === 'image' || item.kind === 'image-only';
  const showImage = isImageKind && isSafeImageSrc(item.imageUrl) && !imgFailed;
  const wantsNameCaption =
    (item.kind === 'both' || item.kind === 'image') && Boolean(item.name.trim());

  const tileSurfaceClass = !isImageKind
    ? ''
    : config.tileStyle === 'white'
      ? 'bg-white'
      : config.tileStyle === 'transparent'
        ? 'bg-transparent'
        : 'bg-slate-950';

  const cardBg = item.bgColor || '#1E293B';
  const cardInk = item.textColor || getContrastTextColor(cardBg);
  const displayLabel = item.name.trim() || 'Image';

  const handleTouchStart = () => {
    if (readOnly || !onEditItem) return;
    didLongPress.current = false;
    longPressTimer.current = window.setTimeout(() => {
      didLongPress.current = true;
      onEditItem(item);
    }, 520);
  };

  const clearLongPress = () => {
    if (longPressTimer.current) {
      clearTimeout(longPressTimer.current);
      longPressTimer.current = null;
    }
  };

  const handleClick = (e: React.MouseEvent) => {
    if (didLongPress.current) {
      e.preventDefault();
      return;
    }
    if (readOnly) return;
    if (onSelectForMove) {
      onSelectForMove(item.id);
    }
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...attributes}
      {...listeners}
      onClick={handleClick}
      onDoubleClick={() => !readOnly && onEditItem?.(item)}
      onTouchStart={handleTouchStart}
      onTouchEnd={clearLongPress}
      onTouchMove={clearLongPress}
      title={item.note ? `${displayLabel} — ${item.note}` : displayLabel}
      className={`group relative select-none shrink-0 flex flex-col overflow-hidden border transition-shadow duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${widthClass} ${radiusClass} ${
        isDragging
          ? 'opacity-40 z-30 shadow-xl ring-2 ring-amber-400 border-amber-400'
          : isSelected
            ? 'ring-2 ring-amber-400 border-amber-400 shadow-lg'
            : config.boardTheme === 'light'
              ? 'border-slate-300 hover:border-slate-400'
              : 'border-slate-700/80 hover:border-slate-500'
      } ${readOnly ? 'cursor-default' : 'cursor-grab active:cursor-grabbing touch-manipulation'}`}
    >
      <div className={`relative w-full overflow-hidden ${aspectClass} ${tileSurfaceClass}`}>
        {showImage ? (
          <img
            src={item.imageUrl}
            alt={displayLabel}
            referrerPolicy="no-referrer"
            draggable={false}
            onError={() => setImgFailed(true)}
            className={`w-full h-full ${
              config.imageFit === 'contain' ? 'object-contain p-1' : 'object-cover'
            }`}
          />
        ) : (
          <div
            style={{ backgroundColor: cardBg, color: cardInk }}
            className="w-full h-full flex items-center justify-center p-1.5 text-center"
          >
            <span className="text-[11px] sm:text-xs font-bold leading-tight break-words line-clamp-4">
              {displayLabel}
            </span>
          </div>
        )}

        {config.captionMode === 'overlay' && showImage && wantsNameCaption && (
          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/45 to-transparent px-1.5 pt-4 pb-1">
            <p className="text-[11px] font-semibold text-white truncate text-center leading-tight">
              {item.name}
            </p>
          </div>
        )}

        {consensus && (
          <div
            className="absolute top-1 left-1 px-1.5 py-0.5 text-[10px] font-mono font-semibold leading-none rounded bg-slate-950/90 text-white border border-white/15 tabular-nums"
            title={`Community Average: Tier ${consensus.topTierLabel} (${consensus.averageScore}/100 across ${consensus.totalVotes} rankings)`}
          >
            Avg {consensus.topTierLabel.slice(0, 4)}
          </div>
        )}

        {!readOnly && onEditItem && (
          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              onEditItem(item);
            }}
            aria-label={`Edit ${displayLabel}`}
            className="absolute top-1 right-1 opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity p-1.5 rounded-md bg-slate-950/85 text-white hover:bg-amber-500 hover:text-slate-950 shadow"
          >
            <Pencil className="w-3 h-3" />
          </button>
        )}
      </div>

      {config.captionMode === 'below' && showImage && wantsNameCaption && (
        <div
          className={`px-1.5 py-1 text-center border-t ${
            config.boardTheme === 'light'
              ? 'bg-white text-slate-900 border-slate-200'
              : 'bg-slate-900 text-slate-100 border-slate-800'
          }`}
        >
          <p className="text-[11px] font-medium truncate leading-tight">{item.name}</p>
        </div>
      )}
    </div>
  );
}
