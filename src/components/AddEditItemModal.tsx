import React, { useEffect, useRef, useState } from 'react';
import { Copy, Image as ImageIcon, ImagePlus, Link2, Trash2, Type, Upload, X } from 'lucide-react';
import { optionalAuthFetch } from '../lib/authClient.ts';
import { getContrastTextColor, isSafeImageSrc, ITEM_CARD_PRESET_COLORS } from '../lib/colorUtils.ts';
import type { TierItem, TierItemKind } from '../types/tier.ts';
import { useToast } from './ToastProvider.tsx';

interface AddEditItemModalProps {
  editingItem?: TierItem | null;
  onClose: () => void;
  onAddItems: (newItems: TierItem[]) => void;
  onUpdateItem: (updated: TierItem) => void;
  onDuplicateItem?: (item: TierItem) => void;
  onDeleteItem?: (itemId: string) => void;
}

export async function uploadImageFileToServer(file: File): Promise<string> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });

  try {
    const res = await optionalAuthFetch('/api/assets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        filename: file.name || 'pasted-image.png',
        mimeType: file.type || 'image/png',
        dataBase64: dataUrl,
      }),
    });
    if (res.ok) {
      const json = await res.json();
      if (json.url) return json.url as string;
    }
  } catch {
    // Fallback to inline data URL when offline or oversized
  }
  return dataUrl;
}

function normalizeInitialKind(k?: TierItemKind): 'both' | 'image-only' | 'text' {
  if (k === 'text') return 'text';
  if (k === 'image-only') return 'image-only';
  return 'both';
}

export function AddEditItemModal({
  editingItem,
  onClose,
  onAddItems,
  onUpdateItem,
  onDuplicateItem,
  onDeleteItem,
}: AddEditItemModalProps) {
  const { showToast } = useToast();
  const isEditing = Boolean(editingItem);

  const [kind, setKind] = useState<'both' | 'image-only' | 'text'>(
    normalizeInitialKind(editingItem?.kind),
  );
  const [name, setName] = useState(editingItem?.name ?? '');
  const [imageUrl, setImageUrl] = useState(editingItem?.imageUrl ?? '');
  const [note, setNote] = useState(editingItem?.note ?? '');
  const [bgColor, setBgColor] = useState(editingItem?.bgColor ?? '#1E293B');
  const [textColor, setTextColor] = useState(editingItem?.textColor ?? '#F8FAFC');
  const [autoTextContrast, setAutoTextContrast] = useState(!editingItem?.textColor);
  const [uploading, setUploading] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const effectiveInk = autoTextContrast ? getContrastTextColor(bgColor) : textColor;
  const usesImage = kind === 'both' || kind === 'image-only';

  useEffect(() => {
    const handlePaste = async (e: ClipboardEvent) => {
      const files = Array.from(e.clipboardData?.files ?? []).filter((f) =>
        f.type.startsWith('image/'),
      );
      if (files.length === 0) return;
      e.preventDefault();
      await handleBatchFiles(files);
    };
    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  });

  const handleBatchFiles = async (files: File[]) => {
    const imageFiles = files.filter((f) => f.type.startsWith('image/'));
    if (imageFiles.length === 0) {
      showToast('Please select image files (PNG, JPEG, WebP, or GIF).', 'error');
      return;
    }
    setUploading(true);
    try {
      const targetKind: TierItemKind = kind === 'image-only' ? 'image-only' : 'both';
      if (!isEditing && imageFiles.length > 1) {
        const created: TierItem[] = [];
        for (const file of imageFiles) {
          const url = await uploadImageFileToServer(file);
          const cleanName =
            file.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ').trim() || 'Image';
          created.push({
            id: `item-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            name: targetKind === 'image-only' ? '' : cleanName.slice(0, 80),
            kind: targetKind,
            imageUrl: url,
          });
        }
        onAddItems(created);
        showToast(`Added ${created.length} image boxes to the bench`, 'success');
        onClose();
        return;
      }

      const file = imageFiles[0];
      const url = await uploadImageFileToServer(file);
      if (kind === 'text') setKind('both');
      setImageUrl(url);
      if (kind !== 'image-only' && !name.trim()) {
        setName(file.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ').trim().slice(0, 80));
      }
      showToast('Image uploaded and ready', 'success');
    } catch {
      showToast('Failed to process image upload', 'error');
    } finally {
      setUploading(false);
    }
  };

  // When adding (not editing), each non-empty line in the name field becomes
  // its own item, so a whole list can be pasted in at once.
  const parsedNames = name
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => line.slice(0, 80));
  const bulkCount = !isEditing && kind !== 'image-only' ? parsedNames.length : 1;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();

    if (kind === 'text' && parsedNames.length === 0) {
      showToast('Enter at least one name for the text card.', 'error');
      return;
    }
    if (kind === 'both' && parsedNames.length === 0) {
      showToast('Enter at least one name for this Image + Name box, or choose Image Only.', 'error');
      return;
    }
    if (usesImage && !isSafeImageSrc(imageUrl)) {
      showToast('Provide a valid image upload or http(s) URL, or switch to Name Only.', 'error');
      return;
    }

    const makeItem = (itemName: string, index: number): TierItem => ({
      id:
        editingItem?.id ??
        `item-${Date.now()}-${index}-${Math.random().toString(36).slice(2, 7)}`,
      name: itemName,
      kind,
      imageUrl: usesImage ? imageUrl.trim() : undefined,
      bgColor: kind === 'text' ? bgColor : undefined,
      textColor: kind === 'text' ? effectiveInk : undefined,
      note: note.trim() ? note.trim().slice(0, 280) : undefined,
    });

    if (isEditing) {
      onUpdateItem(makeItem(trimmedName.slice(0, 80), 0));
      showToast('Updated item box', 'success');
    } else if (kind === 'image-only') {
      onAddItems([makeItem(trimmedName.slice(0, 80), 0)]);
      showToast('Added item box to bench', 'success');
    } else {
      const created = parsedNames.map((itemName, index) => makeItem(itemName, index));
      onAddItems(created);
      showToast(
        created.length === 1
          ? 'Added item box to bench'
          : `Added ${created.length} item boxes to bench`,
        'success',
      );
    }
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
          <h2 className="text-lg font-display font-semibold">
            {isEditing ? 'Edit Item Box' : 'Add Item Box'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 max-h-[84vh] overflow-y-auto">
          {/* 3-Way Type Switcher: Name Only / Image Only / Both */}
          <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-950 border border-slate-800">
            <button
              type="button"
              onClick={() => setKind('both')}
              className={`inline-flex items-center justify-center gap-1.5 py-2 px-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                kind === 'both'
                  ? 'bg-amber-500 text-slate-950'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <ImagePlus className="w-3.5 h-3.5" /> Image + Name
            </button>
            <button
              type="button"
              onClick={() => setKind('image-only')}
              className={`inline-flex items-center justify-center gap-1.5 py-2 px-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                kind === 'image-only'
                  ? 'bg-amber-500 text-slate-950'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <ImageIcon className="w-3.5 h-3.5" /> Image Only
            </button>
            <button
              type="button"
              onClick={() => setKind('text')}
              className={`inline-flex items-center justify-center gap-1.5 py-2 px-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                kind === 'text'
                  ? 'bg-amber-500 text-slate-950'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Type className="w-3.5 h-3.5" /> Name Only
            </button>
          </div>

          {usesImage ? (
            <div className="space-y-3">
              {/* Dropzone */}
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOver(true);
                }}
                onDragLeave={() => setDragOver(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragOver(false);
                  const dropped = Array.from(e.dataTransfer.files);
                  if (dropped.length > 0) void handleBatchFiles(dropped);
                }}
                onClick={() => fileInputRef.current?.click()}
                className={`border-2 border-dashed rounded-xl p-4 text-center cursor-pointer transition-colors ${
                  dragOver
                    ? 'border-amber-400 bg-amber-500/10'
                    : 'border-slate-700 hover:border-slate-500 bg-slate-950/60'
                }`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  multiple={!isEditing}
                  className="hidden"
                  onChange={(e) => {
                    const chosen = Array.from(e.target.files ?? []);
                    if (chosen.length > 0) void handleBatchFiles(chosen);
                  }}
                />
                {imageUrl && isSafeImageSrc(imageUrl) ? (
                  <div className="flex items-center gap-3 text-left">
                    <img
                      src={imageUrl}
                      alt={name || 'Preview'}
                      referrerPolicy="no-referrer"
                      className="w-16 h-16 rounded-lg object-cover border border-slate-700 shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-medium text-emerald-400">Image ready</p>
                      <p className="text-xs text-slate-400 truncate">{imageUrl}</p>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Click or drop another image to replace
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="py-2 flex flex-col items-center gap-1.5">
                    <Upload className="w-5 h-5 text-amber-400" />
                    <p className="text-xs font-medium text-slate-200">
                      {uploading
                        ? 'Uploading image...'
                        : isEditing
                          ? 'Drop image, click to browse, or press Ctrl+V to paste'
                          : 'Drop 1 or multiple images, browse files, or paste (Ctrl+V)'}
                    </p>
                    <p className="text-[11px] text-slate-500">PNG, JPG, WebP, GIF up to 3 MB</p>
                  </div>
                )}
              </div>

              {/* Direct Image URL */}
              <div>
                <label htmlFor="item-img-url" className="block text-xs font-medium text-slate-300 mb-1">
                  Or paste direct image URL
                </label>
                <div className="relative">
                  <Link2 className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="item-img-url"
                    type="url"
                    value={imageUrl}
                    onChange={(e) => setImageUrl(e.target.value)}
                    placeholder="https://example.com/photo.jpg"
                    className="w-full rounded-xl bg-slate-950 border border-slate-700 pl-9 pr-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-400"
                  />
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              {/* Text Card Live Preview */}
              <div className="flex items-center justify-center py-2">
                <div
                  style={{ backgroundColor: bgColor, color: effectiveInk }}
                  className="w-28 h-28 rounded-xl border border-white/15 p-2 flex items-center justify-center text-center shadow-md"
                >
                  <span className="text-xs font-bold leading-tight break-words line-clamp-4">
                    {parsedNames[0] || 'Item Name'}
                  </span>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-xs font-medium text-slate-300">Card Color</span>
                  <div className="flex items-center gap-2">
                    <label className="inline-flex items-center gap-1.5 text-xs text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={autoTextContrast}
                        onChange={(e) => setAutoTextContrast(e.target.checked)}
                        className="accent-amber-500"
                      />
                      Auto text contrast
                    </label>
                    {!autoTextContrast && (
                      <input
                        type="color"
                        value={textColor}
                        onChange={(e) => setTextColor(e.target.value)}
                        aria-label="Card text color"
                        className="w-6 h-6 rounded cursor-pointer bg-transparent border-0"
                      />
                    )}
                    <input
                      type="color"
                      value={bgColor}
                      onChange={(e) => setBgColor(e.target.value)}
                      aria-label="Card background color"
                      className="w-6 h-6 rounded cursor-pointer bg-transparent border-0"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-6 sm:grid-cols-12 gap-1.5">
                  {ITEM_CARD_PRESET_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setBgColor(c)}
                      style={{ backgroundColor: c }}
                      aria-label={`Card color ${c}`}
                      className={`h-7 rounded-md border ${
                        bgColor.toUpperCase() === c.toUpperCase()
                          ? 'ring-2 ring-amber-400 border-white'
                          : 'border-white/15'
                      }`}
                    />
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Item Name & Note */}
          <div>
            <label htmlFor="item-name-input" className="block text-xs font-medium text-slate-300 mb-1">
              {kind === 'image-only'
                ? 'Accessible Label (optional, hidden on tile)'
                : isEditing
                  ? 'Box Name / Caption'
                  : 'Box Names / Captions (one per line)'}
            </label>
            {isEditing || kind === 'image-only' ? (
              <input
                id="item-name-input"
                type="text"
                maxLength={80}
                required={kind !== 'image-only'}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={
                  kind === 'image-only'
                    ? 'Optional label for search & screen readers'
                    : 'e.g., Cortado, Hakata Tonkotsu, Analog Synth'
                }
                className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2 text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-400"
              />
            ) : (
              <>
                <textarea
                  id="item-name-input"
                  required
                  rows={4}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={'One name per line, e.g.:\nCortado\nHakata Tonkotsu\nAnalog Synth'}
                  className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2 text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-400 resize-y"
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  {bulkCount > 1
                    ? `${bulkCount} items will be added, one for each line.`
                    : 'Add several names at once, one per line. Blank lines are ignored.'}
                </p>
              </>
            )}
          </div>

          <div>
            <label htmlFor="item-note-input" className="block text-xs font-medium text-slate-300 mb-1">
              Tooltip Note (optional)
            </label>
            <input
              id="item-note-input"
              type="text"
              maxLength={280}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Shown on hover for extra context..."
              className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-400"
            />
          </div>

          <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-800">
            {isEditing && editingItem ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onDuplicateItem?.(editingItem);
                    onClose();
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200"
                >
                  <Copy className="w-3.5 h-3.5" /> Duplicate
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onDeleteItem?.(editingItem.id);
                    onClose();
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium bg-red-950/70 hover:bg-red-900/80 text-red-200 border border-red-800/70"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Delete
                </button>
              </div>
            ) : (
              <div />
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl text-sm font-medium text-slate-300 hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={uploading}
                className="px-5 py-2 rounded-xl text-sm font-semibold bg-amber-500 text-slate-950 hover:bg-amber-400 disabled:opacity-50"
              >
                {isEditing ? 'Save Box' : bulkCount > 1 ? `Add ${bulkCount} Boxes` : 'Add Box'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
