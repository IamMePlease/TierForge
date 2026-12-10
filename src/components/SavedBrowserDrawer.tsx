import React, { useRef, useState } from 'react';
import { Download, FolderOpen, Trash2, Upload, X } from 'lucide-react';
import {
  deleteLocalRanking,
  exportRankingsJson,
  importRankingsJson,
  listLocalRankings,
} from '../lib/localStorageStore.ts';
import type { LocalGuestRanking } from '../types/tier.ts';
import { useToast } from './ToastProvider.tsx';

interface SavedBrowserDrawerProps {
  open: boolean;
  onClose: () => void;
  onLoadLocalRanking: (record: LocalGuestRanking) => void;
}

export function SavedBrowserDrawer({
  open,
  onClose,
  onLoadLocalRanking,
}: SavedBrowserDrawerProps) {
  const { showToast } = useToast();
  const [records, setRecords] = useState<LocalGuestRanking[]>(() => listLocalRankings());
  const fileRef = useRef<HTMLInputElement>(null);

  if (!open) return null;

  const refresh = () => setRecords(listLocalRankings());

  const handleExportJson = () => {
    const json = exportRankingsJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `tierforge-browser-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast('Exported browser rankings JSON backup', 'success');
  };

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const count = importRankingsJson(text);
      refresh();
      showToast(`Imported ${count} saved ranking(s)`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Invalid JSON backup file', 'error');
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-xs" onClick={onClose}>
      <aside
        className="w-full max-w-md bg-slate-900 border-l border-slate-800 text-slate-100 h-full flex flex-col shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800">
          <div>
            <h2 className="text-base font-display font-semibold">My Saved Browser Rankings</h2>
            <p className="text-xs text-slate-400">
              Auto-saved locally on this device — no sign-in required
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close saved rankings drawer"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Backup Controls */}
        <div className="px-5 py-3 border-b border-slate-800 flex items-center gap-2 bg-slate-950/50">
          <button
            type="button"
            onClick={handleExportJson}
            className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-100"
          >
            <Download className="w-3.5 h-3.5" /> Export JSON
          </button>
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-100"
          >
            <Upload className="w-3.5 h-3.5" /> Import JSON
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={handleImportJson}
          />
        </div>

        {/* List */}
        <div className="flex-1 overflow-y-auto p-5 space-y-3">
          {records.length === 0 ? (
            <div className="py-12 text-center space-y-2">
              <p className="text-sm font-medium text-slate-300">No browser rankings saved yet</p>
              <p className="text-xs text-slate-500 max-w-xs mx-auto">
                Every move you make on any board or template is automatically saved here.
              </p>
            </div>
          ) : (
            records.map((rec) => (
              <div
                key={rec.localKey}
                className="rounded-xl border border-slate-800 bg-slate-950/70 p-3.5 flex items-center justify-between gap-3"
              >
                <div className="min-w-0 flex-1">
                  <h3 className="text-sm font-semibold text-white truncate">{rec.title}</h3>
                  <div className="flex items-center gap-2 mt-1 text-xs text-slate-400 tabular-nums">
                    <span>
                      {rec.rankedCount}/{rec.itemCount} ranked
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{new Date(rec.updatedAt).toLocaleString()}</span>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      onLoadLocalRanking(rec);
                      onClose();
                    }}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-amber-500 text-slate-950 hover:bg-amber-400 text-xs font-semibold"
                  >
                    <FolderOpen className="w-3.5 h-3.5" /> Open
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      deleteLocalRanking(rec.localKey);
                      refresh();
                      showToast('Removed saved browser ranking', 'info');
                    }}
                    aria-label={`Delete ${rec.title}`}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-red-400 hover:bg-slate-800"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </aside>
    </div>
  );
}
