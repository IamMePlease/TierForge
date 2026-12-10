import React, { useState } from 'react';
import { ArrowDown, ArrowUp, Copy, Eraser, Trash2, X } from 'lucide-react';
import { getContrastTextColor, TIER_PRESET_COLORS } from '../lib/colorUtils.ts';
import type { TierRow } from '../types/tier.ts';

interface TierEditModalProps {
  tier: TierRow;
  index: number;
  totalTiers: number;
  itemCountInTier: number;
  onClose: () => void;
  onSave: (updated: TierRow) => void;
  onDuplicate: (tierId: string) => void;
  onClear: (tierId: string) => void;
  onDelete: (tierId: string, deleteItemsInside: boolean) => void;
  onMoveUp: (tierId: string) => void;
  onMoveDown: (tierId: string) => void;
}

export function TierEditModal({
  tier,
  index,
  totalTiers,
  itemCountInTier,
  onClose,
  onSave,
  onDuplicate,
  onClear,
  onDelete,
  onMoveUp,
  onMoveDown,
}: TierEditModalProps) {
  const [label, setLabel] = useState(tier.label);
  const [color, setColor] = useState(tier.color);
  const [textColorMode, setTextColorMode] = useState<'auto' | 'custom'>(tier.textColorMode);
  const [customTextColor, setCustomTextColor] = useState(
    tier.customTextColor || getContrastTextColor(tier.color),
  );
  const [confirmDeleteWithItems, setConfirmDeleteWithItems] = useState(false);

  const previewInk =
    textColorMode === 'custom' ? customTextColor : getContrastTextColor(color);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave({
      ...tier,
      label: label.slice(0, 500) || 'Tier',
      color,
      textColorMode,
      customTextColor: textColorMode === 'custom' ? customTextColor : undefined,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-2xl bg-slate-900 border border-slate-800 text-slate-100 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800">
          <h2 className="text-lg font-display font-semibold">Customize Tier Row</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-5 max-h-[82vh] overflow-y-auto">
          {/* Live Preview */}
          <div className="flex items-stretch rounded-lg overflow-hidden border border-slate-700">
            <div
              style={{ backgroundColor: color, color: previewInk }}
              className="w-36 min-h-[76px] p-3 flex items-center justify-center text-center font-display font-bold text-sm break-words whitespace-pre-wrap"
            >
              {label || 'Tier'}
            </div>
            <div className="flex-1 bg-slate-950/60 p-3 flex items-center justify-between text-xs text-slate-400">
              <span>Preview with auto-scaling row height</span>
              <span className="font-mono tabular-nums">{itemCountInTier} items</span>
            </div>
          </div>

          {/* Tier Name (500 chars) */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="tier-label-input" className="text-sm font-medium text-slate-200">
                Tier Name or Description
              </label>
              <span className="text-xs font-mono text-slate-400 tabular-nums">
                {label.length} / 500
              </span>
            </div>
            <textarea
              id="tier-label-input"
              rows={3}
              maxLength={500}
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="e.g., S, Masterpiece, or a multi-line rubric description..."
              className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-400"
            />
          </div>

          {/* Preset Colors + Hex Picker */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm font-medium text-slate-200">Background Color</span>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  aria-label="Pick custom background hex color"
                  value={/^#[0-9a-fA-F]{6}$/.test(color) ? color : '#EF4444'}
                  onChange={(e) => setColor(e.target.value.toUpperCase())}
                  className="w-8 h-8 rounded cursor-pointer bg-transparent border-0"
                />
                <input
                  type="text"
                  value={color}
                  onChange={(e) => setColor(e.target.value)}
                  className="w-24 rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1 text-xs font-mono text-slate-100"
                  aria-label="Hex color code"
                />
              </div>
            </div>
            <div className="grid grid-cols-6 sm:grid-cols-12 gap-2">
              {TIER_PRESET_COLORS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setColor(preset)}
                  aria-label={`Select color ${preset}`}
                  style={{ backgroundColor: preset }}
                  className={`h-8 rounded-lg border transition-transform ${
                    color.toUpperCase() === preset.toUpperCase()
                      ? 'ring-2 ring-white border-white scale-105'
                      : 'border-white/15 hover:scale-105'
                  }`}
                />
              ))}
            </div>
          </div>

          {/* Text Color Mode */}
          <div>
            <span className="block text-sm font-medium text-slate-200 mb-2">
              Label Text Contrast
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setTextColorMode('auto')}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                  textColorMode === 'auto'
                    ? 'bg-amber-500 text-slate-950 border-amber-400'
                    : 'bg-slate-950 text-slate-300 border-slate-700 hover:border-slate-500'
                }`}
              >
                Auto Contrast
              </button>
              <button
                type="button"
                onClick={() => setTextColorMode('custom')}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                  textColorMode === 'custom'
                    ? 'bg-amber-500 text-slate-950 border-amber-400'
                    : 'bg-slate-950 text-slate-300 border-slate-700 hover:border-slate-500'
                }`}
              >
                Manual Override
              </button>

              {textColorMode === 'custom' && (
                <div className="flex items-center gap-2 ml-auto">
                  <button
                    type="button"
                    onClick={() => setCustomTextColor('#FFFFFF')}
                    className="px-2.5 py-1 rounded bg-slate-950 border border-slate-700 text-xs text-white"
                  >
                    White
                  </button>
                  <button
                    type="button"
                    onClick={() => setCustomTextColor('#0F172A')}
                    className="px-2.5 py-1 rounded bg-white border border-slate-300 text-xs text-slate-900"
                  >
                    Dark
                  </button>
                  <input
                    type="color"
                    value={customTextColor}
                    onChange={(e) => setCustomTextColor(e.target.value)}
                    aria-label="Custom text color"
                    className="w-7 h-7 rounded cursor-pointer bg-transparent border-0"
                  />
                </div>
              )}
            </div>
          </div>

          {/* Row Actions */}
          <div className="pt-2 border-t border-slate-800 space-y-2">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={index === 0}
                onClick={() => {
                  onMoveUp(tier.id);
                  onClose();
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium bg-slate-800 hover:bg-slate-700 disabled:opacity-40"
              >
                <ArrowUp className="w-3.5 h-3.5" /> Move Up
              </button>
              <button
                type="button"
                disabled={index === totalTiers - 1}
                onClick={() => {
                  onMoveDown(tier.id);
                  onClose();
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium bg-slate-800 hover:bg-slate-700 disabled:opacity-40"
              >
                <ArrowDown className="w-3.5 h-3.5" /> Move Down
              </button>
              <button
                type="button"
                onClick={() => {
                  onDuplicate(tier.id);
                  onClose();
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium bg-slate-800 hover:bg-slate-700"
              >
                <Copy className="w-3.5 h-3.5" /> Duplicate
              </button>
              <button
                type="button"
                disabled={itemCountInTier === 0}
                onClick={() => {
                  onClear(tier.id);
                  onClose();
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium bg-slate-800 hover:bg-slate-700 disabled:opacity-40"
              >
                <Eraser className="w-3.5 h-3.5" /> Clear to Bench
              </button>
              <button
                type="button"
                disabled={totalTiers <= 1}
                onClick={() => {
                  if (itemCountInTier > 0 && !confirmDeleteWithItems) {
                    setConfirmDeleteWithItems(true);
                  } else {
                    onDelete(tier.id, false);
                    onClose();
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium bg-red-950/70 text-red-200 border border-red-800/70 hover:bg-red-900/80 disabled:opacity-40 ml-auto"
              >
                <Trash2 className="w-3.5 h-3.5" /> Delete Row
              </button>
            </div>

            {confirmDeleteWithItems && (
              <div className="p-3 rounded-xl bg-red-950/60 border border-red-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                <span className="text-red-100">
                  This tier contains {itemCountInTier} item(s). Keep items in the bench?
                </span>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      onDelete(tier.id, false);
                      onClose();
                    }}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-800 text-white hover:bg-slate-700 font-medium"
                  >
                    Move to Bench & Delete
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onDelete(tier.id, true);
                      onClose();
                    }}
                    className="px-2.5 py-1.5 rounded-lg bg-red-600 text-white hover:bg-red-500 font-medium"
                  >
                    Delete Items Too
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-sm font-medium text-slate-300 hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-xl text-sm font-semibold bg-amber-500 text-slate-950 hover:bg-amber-400"
            >
              Save Tier
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
