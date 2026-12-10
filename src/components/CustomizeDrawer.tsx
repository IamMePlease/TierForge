import { Plus, RotateCcw, X } from 'lucide-react';
import type {
  BoardConfig,
  BoardTheme,
  CaptionMode,
  ImageFit,
  TileAspect,
  TileSize,
  TileStyle,
} from '../types/tier.ts';

interface CustomizeDrawerProps {
  open: boolean;
  config: BoardConfig;
  onClose: () => void;
  onChange: (next: BoardConfig) => void;
  onAddTierRow: () => void;
  onResetPlacements: () => void;
}

export function CustomizeDrawer({
  open,
  config,
  onClose,
  onChange,
  onAddTierRow,
  onResetPlacements,
}: CustomizeDrawerProps) {
  if (!open) return null;

  const update = <K extends keyof BoardConfig>(key: K, value: BoardConfig[K]) => {
    onChange({ ...config, [key]: value });
  };

  const segBtn = (active: boolean) =>
    `flex-1 py-1.5 px-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
      active
        ? 'bg-amber-500 text-slate-950 font-semibold'
        : 'text-slate-400 hover:text-white'
    }`;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-xs" onClick={onClose}>
      <aside
        className="w-full max-w-sm bg-slate-900 border-l border-slate-800 text-slate-100 h-full flex flex-col shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800">
          <h2 className="text-base font-display font-semibold">Board & Tile Settings</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close customize drawer"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-6">
          {/* Board Header */}
          <div className="space-y-3">
            <h3 className="text-xs font-semibold text-slate-400 tracking-wide">Board Header</h3>
            <div>
              <label className="block text-xs text-slate-300 mb-1">Board Title</label>
              <input
                type="text"
                maxLength={120}
                value={config.title}
                onChange={(e) => update('title', e.target.value)}
                className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-amber-400"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-300 mb-1">Subtitle (optional)</label>
              <input
                type="text"
                maxLength={180}
                value={config.subtitle}
                onChange={(e) => update('subtitle', e.target.value)}
                className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white focus:outline-none focus:ring-2 focus:ring-amber-400"
              />
            </div>
            <div className="flex items-center justify-between pt-1">
              <span className="text-xs text-slate-300">Show Header on Board & PNG</span>
              <input
                type="checkbox"
                checked={config.showHeader}
                onChange={(e) => update('showHeader', e.target.checked)}
                className="w-4 h-4 accent-amber-500"
              />
            </div>
            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-300">Include Studio Watermark in PNG</span>
              <input
                type="checkbox"
                checked={config.showWatermark}
                onChange={(e) => update('showWatermark', e.target.checked)}
                className="w-4 h-4 accent-amber-500"
              />
            </div>
          </div>

          {/* Board Theme */}
          <div className="space-y-2">
            <span className="block text-xs font-semibold text-slate-400">Board Theme</span>
            <div className="flex gap-1 p-1 rounded-xl bg-slate-950 border border-slate-800">
              {(
                [
                  ['dark', 'Dark'],
                  ['black', 'Pure Black'],
                  ['light', 'Light'],
                ] as [BoardTheme, string][]
              ).map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => update('boardTheme', val)}
                  className={segBtn(config.boardTheme === val)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* Tile Size */}
          <div className="space-y-2">
            <span className="block text-xs font-semibold text-slate-400">Tile Size</span>
            <div className="flex gap-1 p-1 rounded-xl bg-slate-950 border border-slate-800">
              {(
                [
                  ['sm', 'Small'],
                  ['md', 'Medium'],
                  ['lg', 'Large'],
                ] as [TileSize, string][]
              ).map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => update('tileSize', val)}
                  className={segBtn(config.tileSize === val)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* Aspect Ratio */}
          <div className="space-y-2">
            <span className="block text-xs font-semibold text-slate-400">Tile Aspect Ratio</span>
            <div className="flex gap-1 p-1 rounded-xl bg-slate-950 border border-slate-800">
              {(
                [
                  ['1:1', 'Square 1:1'],
                  ['3:4', 'Portrait 3:4'],
                  ['4:3', 'Landscape 4:3'],
                ] as [TileAspect, string][]
              ).map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => update('tileAspect', val)}
                  className={segBtn(config.tileAspect === val)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* Image Fit */}
          <div className="space-y-2">
            <span className="block text-xs font-semibold text-slate-400">Image Fit</span>
            <div className="flex gap-1 p-1 rounded-xl bg-slate-950 border border-slate-800">
              {(
                [
                  ['cover', 'Fill (Cover)'],
                  ['contain', 'No Crop (Contain)'],
                ] as [ImageFit, string][]
              ).map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => update('imageFit', val)}
                  className={segBtn(config.imageFit === val)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* Tile Background Style */}
          <div className="space-y-2">
            <span className="block text-xs font-semibold text-slate-400">Tile Background</span>
            <div className="flex gap-1 p-1 rounded-xl bg-slate-950 border border-slate-800">
              {(
                [
                  ['dark', 'Dark'],
                  ['white', 'White'],
                  ['transparent', 'Transparent'],
                ] as [TileStyle, string][]
              ).map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => update('tileStyle', val)}
                  className={segBtn(config.tileStyle === val)}
                >
                  {label}
                </button>
              ))}
            </div>
            <label className="flex items-center justify-between pt-2 cursor-pointer">
              <span className="text-xs text-slate-300">Rounded Tile Corners</span>
              <input
                type="checkbox"
                checked={config.roundedTiles}
                onChange={(e) => update('roundedTiles', e.target.checked)}
                className="w-4 h-4 accent-amber-500"
              />
            </label>
          </div>

          {/* Captions */}
          <div className="space-y-2">
            <span className="block text-xs font-semibold text-slate-400">Item Name Captions</span>
            <div className="flex gap-1 p-1 rounded-xl bg-slate-950 border border-slate-800">
              {(
                [
                  ['below', 'Below'],
                  ['overlay', 'Overlay'],
                  ['none', 'Hidden'],
                ] as [CaptionMode, string][]
              ).map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => update('captionMode', val)}
                  className={segBtn(config.captionMode === val)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* Board Actions */}
          <div className="pt-3 border-t border-slate-800 space-y-2">
            <button
              type="button"
              onClick={onAddTierRow}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-white"
            >
              <Plus className="w-4 h-4" /> Add Tier Row
            </button>
            <button
              type="button"
              onClick={onResetPlacements}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-slate-950 border border-slate-700 hover:border-slate-500 text-xs font-medium text-slate-300"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Move All Items Back to Bench
            </button>
          </div>
        </div>
      </aside>
    </div>
  );
}
