import React, { useState } from 'react';
import { Globe, LogIn, X } from 'lucide-react';
import { authFetch } from '../lib/authClient.ts';
import type { PublicTemplate, StartMode, TierBoardState } from '../types/tier.ts';
import { useToast } from './ToastProvider.tsx';

export const TEMPLATE_CATEGORIES = [
  'General',
  'Food & Drink',
  'Tech & Gear',
  'Gaming',
  'Movies & TV',
  'Music',
  'Sports',
  'Anime',
];

interface PublishTemplateModalProps {
  open: boolean;
  isSignedIn: boolean;
  state: TierBoardState;
  editingTemplate?: PublicTemplate | null;
  onSignIn: () => void | Promise<void>;
  onClose: () => void;
  onPublished: (tpl: PublicTemplate) => void;
}

export function PublishTemplateModal({
  open,
  isSignedIn,
  state,
  editingTemplate,
  onSignIn,
  onClose,
  onPublished,
}: PublishTemplateModalProps) {
  const { showToast } = useToast();
  const isUpdatingOwned = Boolean(editingTemplate?.isOwner);

  const firstImage =
    Object.values(state.items).find(
      (i) => (i.kind === 'both' || i.kind === 'image' || i.kind === 'image-only') && i.imageUrl,
    )?.imageUrl ?? '';

  const [title, setTitle] = useState(
    editingTemplate?.title || state.boardConfig.title || 'My Public Template',
  );
  const [description, setDescription] = useState(
    editingTemplate?.description || state.boardConfig.subtitle || '',
  );
  const [category, setCategory] = useState(editingTemplate?.category || 'General');
  const [tagsInput, setTagsInput] = useState((editingTemplate?.tags ?? []).join(', '));
  const [coverUrl, setCoverUrl] = useState(editingTemplate?.coverUrl || firstImage);
  const [startMode, setStartMode] = useState<StartMode>(editingTemplate?.startMode || 'empty');
  const [submitting, setSubmitting] = useState(false);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSignedIn) return;
    const itemList = Object.values(state.items);
    if (itemList.length === 0) {
      showToast('Add at least one item box before publishing a template.', 'error');
      return;
    }

    setSubmitting(true);
    try {
      const tags = tagsInput
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean)
        .slice(0, 8);

      const endpoint = isUpdatingOwned
        ? `/api/templates/${editingTemplate!.slug}`
        : '/api/templates';
      const method = isUpdatingOwned ? 'PUT' : 'POST';

      const res = await authFetch(endpoint, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: title.trim(),
          description: description.trim(),
          category,
          tags,
          coverUrl: coverUrl.trim(),
          startMode,
          boardConfig: { ...state.boardConfig, title: title.trim(), subtitle: description.trim() },
          tiers: state.tiers,
          items: itemList,
          initialPlacements: state.placements,
          isPublic: true,
        }),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'Failed to publish template');
      }

      const json = await res.json();
      showToast(
        isUpdatingOwned ? 'Template updated' : 'Published public template',
        'success',
      );
      onPublished(json.template);
      onClose();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to publish template', 'error');
    } finally {
      setSubmitting(false);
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
          <h2 className="text-lg font-display font-semibold">
            {isUpdatingOwned ? 'Update Published Template' : 'Publish Public Template'}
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

        {!isSignedIn ? (
          <div className="p-6 text-center space-y-4">
            <Globe className="w-8 h-8 text-amber-400 mx-auto" />
            <div className="space-y-1">
              <h3 className="text-base font-semibold text-white">Sign in to Publish Templates</h3>
              <p className="text-xs text-slate-400 max-w-sm mx-auto">
                Sign in with your verified email or username so you can manage, edit, and track usage on your published templates. Anyone can still rank templates without signing in.
              </p>
            </div>
            <button
              type="button"
              onClick={onSignIn}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-amber-500 text-slate-950 hover:bg-amber-400 font-semibold text-sm"
            >
              <LogIn className="w-4 h-4" /> Sign In or Create Account
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="p-5 space-y-4 max-h-[82vh] overflow-y-auto">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                Template Title
              </label>
              <input
                type="text"
                required
                maxLength={120}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-amber-400"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                Description
              </label>
              <textarea
                rows={2}
                maxLength={600}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="What makes this template fun to rank?"
                className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2 text-xs text-white focus:outline-none focus:ring-2 focus:ring-amber-400"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Category</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white focus:outline-none focus:ring-2 focus:ring-amber-400"
                >
                  {TEMPLATE_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Tags (comma-separated)
                </label>
                <input
                  type="text"
                  value={tagsInput}
                  onChange={(e) => setTagsInput(e.target.value)}
                  placeholder="coffee, espresso, cafe"
                  className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white focus:outline-none focus:ring-2 focus:ring-amber-400"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                Cover Preview Image URL (optional)
              </label>
              <input
                type="text"
                value={coverUrl}
                onChange={(e) => setCoverUrl(e.target.value)}
                placeholder="/api/assets/... or https://..."
                className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white focus:outline-none focus:ring-2 focus:ring-amber-400"
              />
            </div>

            <div className="space-y-1.5">
              <span className="block text-xs font-medium text-slate-300">
                Visitor Starting Layout
              </span>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setStartMode('empty')}
                  className={`p-3 rounded-xl border text-left transition-colors ${
                    startMode === 'empty'
                      ? 'bg-amber-500/15 border-amber-400 text-white'
                      : 'bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-600'
                  }`}
                >
                  <p className="text-xs font-semibold">Empty Bench</p>
                  <p className="text-[11px] opacity-75 mt-0.5">
                    Visitors start with all items unranked in the bench.
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => setStartMode('pre_ranked')}
                  className={`p-3 rounded-xl border text-left transition-colors ${
                    startMode === 'pre_ranked'
                      ? 'bg-amber-500/15 border-amber-400 text-white'
                      : 'bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-600'
                  }`}
                >
                  <p className="text-xs font-semibold">Pre-Ranked Layout</p>
                  <p className="text-[11px] opacity-75 mt-0.5">
                    Visitors start with your current tier placements.
                  </p>
                </button>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-800">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl text-sm font-medium text-slate-300 hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-5 py-2 rounded-xl text-sm font-semibold bg-amber-500 text-slate-950 hover:bg-amber-400 disabled:opacity-50"
              >
                {submitting
                  ? 'Saving...'
                  : isUpdatingOwned
                    ? 'Save Template Updates'
                    : 'Publish Template'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
