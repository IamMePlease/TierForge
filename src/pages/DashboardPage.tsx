import { useCallback, useEffect, useState } from 'react';
import { ExternalLink, FolderOpen, LogIn, Trash2 } from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import type { PublicTemplate, SavedRankingRecord } from '../types/tier.ts';
import { useToast } from '../components/ToastProvider.tsx';

interface DashboardPageProps {
  isSignedIn: boolean;
  userEmail: string;
  userName: string;
  onSignIn: () => Promise<void>;
  onOpenTemplate: (slug: string) => void;
  onOpenRanking: (shareId: string) => void;
  onOpenSavedDrawer: () => void;
}

export function DashboardPage({
  isSignedIn,
  userEmail,
  userName,
  onSignIn,
  onOpenTemplate,
  onOpenRanking,
  onOpenSavedDrawer,
}: DashboardPageProps) {
  const { showToast } = useToast();
  const [myTemplates, setMyTemplates] = useState<PublicTemplate[]>([]);
  const [myRankings, setMyRankings] = useState<SavedRankingRecord[]>([]);
  const [loading, setLoading] = useState(false);

  const loadAccountData = useCallback(async () => {
    if (!isSignedIn) return;
    setLoading(true);
    try {
      const [tplRes, rankRes] = await Promise.all([
        authFetch('/api/templates?mine=true'),
        authFetch('/api/rankings'),
      ]);
      if (tplRes.ok) {
        const j = await tplRes.json();
        setMyTemplates(j.templates ?? []);
      }
      if (rankRes.ok) {
        const j = await rankRes.json();
        setMyRankings(j.rankings ?? []);
      }
    } catch {
      showToast('Failed to load account items', 'error');
    } finally {
      setLoading(false);
    }
  }, [isSignedIn, showToast]);

  useEffect(() => {
    void loadAccountData();
  }, [loadAccountData]);

  const handleDeleteTemplate = async (slug: string) => {
    try {
      const res = await authFetch(`/api/templates/${slug}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Delete failed');
      setMyTemplates((prev) => prev.filter((t) => t.slug !== slug));
      showToast('Deleted published template', 'info');
    } catch {
      showToast('Could not delete template', 'error');
    }
  };

  const handleDeleteRanking = async (shareId: string) => {
    try {
      const res = await authFetch(`/api/rankings/${shareId}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Delete failed');
      setMyRankings((prev) => prev.filter((r) => r.shareId !== shareId));
      showToast('Deleted cloud ranking', 'info');
    } catch {
      showToast('Could not delete ranking', 'error');
    }
  };

  if (!isSignedIn) {
    return (
      <div className="max-w-xl mx-auto py-16 text-center space-y-5">
        <div className="space-y-2">
          <h1 className="text-2xl font-display font-bold text-white">Account Dashboard</h1>
          <p className="text-sm text-slate-400">
            Sign in with Google to sync rankings across devices, edit templates you published, and manage shared links.
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={onSignIn}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-amber-500 text-slate-950 hover:bg-amber-400 font-semibold text-sm"
          >
            <LogIn className="w-4 h-4" /> Sign in with Google
          </button>
          <button
            type="button"
            onClick={onOpenSavedDrawer}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-slate-900 border border-slate-700 hover:border-slate-500 text-slate-200 font-medium text-sm"
          >
            <FolderOpen className="w-4 h-4" /> View Local Browser Rankings
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-800">
        <div>
          <h1 className="text-2xl font-display font-bold text-white">
            {userName || 'Creator'}&apos;s Dashboard
          </h1>
          <p className="text-xs text-slate-400 mt-0.5">{userEmail}</p>
        </div>
        <button
          type="button"
          onClick={onOpenSavedDrawer}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-900 border border-slate-700 hover:border-slate-500 text-xs font-medium text-slate-200 self-start"
        >
          <FolderOpen className="w-3.5 h-3.5" /> Browser Local Saves
        </button>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="h-40 rounded-2xl bg-slate-900/60 border border-slate-800 animate-pulse" />
          <div className="h-40 rounded-2xl bg-slate-900/60 border border-slate-800 animate-pulse" />
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          {/* Cloud Synced Rankings */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-display font-semibold text-white">
                Cloud-Synced Rankings
              </h2>
              <span className="text-xs font-mono text-slate-400 tabular-nums">
                {myRankings.length} saved
              </span>
            </div>

            {myRankings.length === 0 ? (
              <div className="rounded-2xl border border-slate-800 bg-slate-900/40 p-8 text-center text-xs text-slate-400">
                Click &ldquo;Sync to Account&rdquo; inside any board to save a cloud ranking here.
              </div>
            ) : (
              <div className="space-y-2.5">
                {myRankings.map((r) => (
                  <div
                    key={r.shareId}
                    className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0 flex-1">
                      <h3 className="text-sm font-semibold text-white truncate">{r.title}</h3>
                      <p className="text-xs text-slate-400 mt-0.5 tabular-nums">
                        {r.items.length} items · Updated {new Date(r.updatedAt).toLocaleDateString()}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => onOpenRanking(r.shareId)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-amber-500 text-slate-950 hover:bg-amber-400 text-xs font-semibold"
                      >
                        <ExternalLink className="w-3.5 h-3.5" /> Open
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteRanking(r.shareId)}
                        aria-label={`Delete ${r.title}`}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-red-400 hover:bg-slate-800"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Published Templates */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-display font-semibold text-white">
                Published Templates
              </h2>
              <span className="text-xs font-mono text-slate-400 tabular-nums">
                {myTemplates.length} templates
              </span>
            </div>

            {myTemplates.length === 0 ? (
              <div className="rounded-2xl border border-slate-800 bg-slate-900/40 p-8 text-center text-xs text-slate-400">
                Publish any custom board as a public template to share and edit it here.
              </div>
            ) : (
              <div className="space-y-2.5">
                {myTemplates.map((t) => (
                  <div
                    key={t.slug}
                    className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0 flex-1">
                      <h3 className="text-sm font-semibold text-white truncate">{t.title}</h3>
                      <p className="text-xs text-slate-400 mt-0.5 tabular-nums">
                        {t.category} · {t.items.length} items · {t.useCount} uses
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => onOpenTemplate(t.slug)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-white"
                      >
                        Edit / Rank
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteTemplate(t.slug)}
                        aria-label={`Delete ${t.title}`}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-red-400 hover:bg-slate-800"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
