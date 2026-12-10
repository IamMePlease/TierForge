import { useState } from 'react';
import { Check, ClipboardCopy, Download, Image as ImageIcon, Link2, Sparkles, X } from 'lucide-react';
import { copyBoardPngToClipboard, downloadBoardPng } from '../lib/canvasExport.ts';
import { optionalAuthFetch } from '../lib/authClient.ts';
import { compressBoardToQueryParam } from '../lib/localStorageStore.ts';
import type { TierBoardState } from '../types/tier.ts';
import { useToast } from './ToastProvider.tsx';

interface ShareExportModalProps {
  open: boolean;
  state: TierBoardState;
  templateId: number | null;
  templateSlug: string | null;
  onClose: () => void;
  onSavedToCloud?: (shareId: string) => void;
}

export function ShareExportModal({
  open,
  state,
  templateId,
  templateSlug,
  onClose,
  onSavedToCloud,
}: ShareExportModalProps) {
  const { showToast } = useToast();
  const [exporting, setExporting] = useState(false);
  const [creatingLink, setCreatingLink] = useState(false);
  const [shareUrl, setShareUrl] = useState('');
  const [copiedUrl, setCopiedUrl] = useState(false);

  if (!open) return null;

  const handleDownloadPng = async () => {
    setExporting(true);
    try {
      const { fallbackTextCount } = await downloadBoardPng(state);
      showToast(
        fallbackTextCount > 0
          ? `PNG downloaded (${fallbackTextCount} external image(s) rendered as text tiles due to host CORS)`
          : 'High-resolution 2x PNG downloaded',
        'success',
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to export PNG', 'error');
    } finally {
      setExporting(false);
    }
  };

  const handleCopyPng = async () => {
    setExporting(true);
    try {
      const { fallbackTextCount } = await copyBoardPngToClipboard(state);
      showToast(
        fallbackTextCount > 0
          ? `Copied PNG to clipboard (${fallbackTextCount} CORS-restricted image(s) rendered as text)`
          : 'Copied 2x PNG image to clipboard',
        'success',
      );
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Clipboard image copy failed — try Download PNG',
        'error',
      );
    } finally {
      setExporting(false);
    }
  };

  const handleCreateDatabaseShareLink = async () => {
    setCreatingLink(true);
    try {
      const res = await optionalAuthFetch('/api/rankings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          templateId,
          templateSlug,
          title: state.boardConfig.title || 'Shared Tier List',
          subtitle: state.boardConfig.subtitle || '',
          boardConfig: state.boardConfig,
          tiers: state.tiers,
          items: Object.values(state.items),
          placements: state.placements,
          isPublic: true,
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'Failed to create share link');
      }
      const json = await res.json();
      const url = `${window.location.origin}/s/${json.ranking.shareId}`;
      setShareUrl(url);
      await navigator.clipboard?.writeText(url).catch(() => {});
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 2000);
      onSavedToCloud?.(json.ranking.shareId);
      showToast('Shareable snapshot link created & copied', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not create snapshot link', 'error');
    } finally {
      setCreatingLink(false);
    }
  };

  const handleCreateCompactUrlLink = async () => {
    try {
      const encoded = compressBoardToQueryParam(state);
      const url = `${window.location.origin}/?snap=${encoded}`;
      setShareUrl(url);
      await navigator.clipboard?.writeText(url).catch(() => {});
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 2000);
      showToast('Compressed snapshot URL copied', 'success');
    } catch {
      showToast('Board is too large for URL compression — use Snapshot Link instead', 'error');
    }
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
          <h2 className="text-lg font-display font-semibold">Export PNG & Share Link</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-6">
          {/* High-Res PNG Export */}
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-white">
              <ImageIcon className="w-4 h-4 text-amber-400" />
              <span>High-Resolution PNG (2x DPI)</span>
            </div>
            <p className="text-xs text-slate-400 leading-relaxed">
              Renders only your ranked tier board cleanly without editor buttons, scrollbars, or the unranked bench.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={exporting}
                onClick={handleDownloadPng}
                className="inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-amber-500 text-slate-950 hover:bg-amber-400 font-semibold text-sm disabled:opacity-50"
              >
                <Download className="w-4 h-4" />
                {exporting ? 'Rendering...' : 'Download PNG'}
              </button>
              <button
                type="button"
                disabled={exporting}
                onClick={handleCopyPng}
                className="inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 font-medium text-sm disabled:opacity-50"
              >
                <ClipboardCopy className="w-4 h-4" />
                Copy Image
              </button>
            </div>
          </div>

          <div className="border-t border-slate-800" />

          {/* Read-Only Share Link */}
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-white">
              <Link2 className="w-4 h-4 text-amber-400" />
              <span>Shareable Read-Only Ranking Link</span>
            </div>
            <p className="text-xs text-slate-400 leading-relaxed">
              Generate a permanent snapshot link stored in the database (works for guests too) or a self-contained compressed URL.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={creatingLink}
                onClick={handleCreateDatabaseShareLink}
                className="inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-slate-100 text-slate-950 hover:bg-white font-semibold text-xs disabled:opacity-50"
              >
                <Sparkles className="w-3.5 h-3.5" />
                {creatingLink ? 'Creating Link...' : 'Create Snapshot Link'}
              </button>
              <button
                type="button"
                onClick={handleCreateCompactUrlLink}
                className="inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-medium text-xs"
              >
                <Link2 className="w-3.5 h-3.5" />
                Compressed URL Link
              </button>
            </div>

            {shareUrl && (
              <div className="flex items-center gap-2 p-2 rounded-xl bg-slate-950 border border-slate-800">
                <input
                  type="text"
                  readOnly
                  value={shareUrl}
                  aria-label="Generated share URL"
                  className="flex-1 bg-transparent text-xs font-mono text-slate-200 px-2 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={async () => {
                    await navigator.clipboard?.writeText(shareUrl);
                    setCopiedUrl(true);
                    showToast('Link copied to clipboard', 'success');
                    setTimeout(() => setCopiedUrl(false), 2000);
                  }}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-amber-500 text-slate-950 text-xs font-semibold shrink-0"
                >
                  {copiedUrl ? <Check className="w-3.5 h-3.5" /> : <ClipboardCopy className="w-3.5 h-3.5" />}
                  {copiedUrl ? 'Copied' : 'Copy'}
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
