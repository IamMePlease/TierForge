import { useEffect, useState } from 'react';
import { ArrowRight, Layers, Search } from 'lucide-react';
import { isSafeImageSrc } from '../lib/colorUtils.ts';
import type { PublicTemplate } from '../types/tier.ts';
import { TEMPLATE_CATEGORIES } from '../components/PublishTemplateModal.tsx';

interface ExploreTemplatesPageProps {
  onUseTemplate: (slug: string) => void;
}

const ALL_CATEGORIES = ['All', ...TEMPLATE_CATEGORIES];

export function ExploreTemplatesPage({ onUseTemplate }: ExploreTemplatesPageProps) {
  const [templates, setTemplates] = useState<PublicTemplate[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('All');
  const [sort, setSort] = useState<'popular' | 'newest'>('popular');

  useEffect(() => {
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setLoading(true);
      setError('');
      try {
        const params = new URLSearchParams();
        if (query.trim()) params.set('q', query.trim());
        if (category !== 'All') params.set('category', category);
        params.set('sort', sort);

        const res = await fetch(`/api/templates?${params.toString()}`);
        if (!res.ok) throw new Error('Failed to load templates');
        const json = await res.json();
        if (!cancelled) {
          setTemplates(json.templates ?? []);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to load templates');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 180);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, category, sort]);

  return (
    <div className="space-y-6">
      {/* Header & Controls */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl sm:text-3xl font-display font-bold tracking-tight text-white text-balance">
            Explore Community Templates
          </h1>
          <p className="text-sm text-slate-400">
            Jump straight into any public tier list — rank freely as a guest or sync to your account.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 sm:flex-initial">
            <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search templates..."
              className="w-full sm:w-64 rounded-xl bg-slate-900 border border-slate-800 pl-10 pr-3.5 py-2 text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-400"
            />
          </div>

          <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-900 border border-slate-800">
            <button
              type="button"
              onClick={() => setSort('popular')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                sort === 'popular'
                  ? 'bg-amber-500 text-slate-950 font-semibold'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Most Popular
            </button>
            <button
              type="button"
              onClick={() => setSort('newest')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                sort === 'newest'
                  ? 'bg-amber-500 text-slate-950 font-semibold'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Newest
            </button>
          </div>
        </div>
      </div>

      {/* Category Filter Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {ALL_CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setCategory(cat)}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-medium transition-colors whitespace-nowrap shrink-0 border ${
              category === cat
                ? 'bg-slate-100 text-slate-950 border-slate-100 font-semibold'
                : 'bg-slate-900/80 text-slate-300 border-slate-800 hover:border-slate-600'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Results */}
      {error && (
        <div className="p-4 rounded-xl bg-red-950/60 border border-red-800 text-sm text-red-200">
          {error}
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="h-72 rounded-2xl border border-slate-800 bg-slate-900/50 animate-pulse"
            />
          ))}
        </div>
      ) : templates.length === 0 ? (
        <div className="rounded-2xl border border-slate-800 bg-slate-900/40 p-12 text-center space-y-2">
          <Layers className="w-8 h-8 text-slate-500 mx-auto" />
          <p className="text-sm font-semibold text-slate-200">No templates matched your search</p>
          <p className="text-xs text-slate-400">
            Try clearing your filter or publish your own custom board as a public template.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {templates.map((tpl) => {
            const hasCover = isSafeImageSrc(tpl.coverUrl);
            return (
              <article
                key={tpl.id}
                className="group rounded-2xl border border-slate-800 bg-slate-900/75 overflow-hidden flex flex-col hover:border-slate-600 transition-colors"
              >
                <div className="relative h-44 bg-slate-950 overflow-hidden border-b border-slate-800">
                  {hasCover ? (
                    <img
                      src={tpl.coverUrl}
                      alt={tpl.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-200"
                    />
                  ) : (
                    <div className="w-full h-full p-4 flex flex-col justify-between bg-gradient-to-br from-slate-900 to-slate-950">
                      <div className="flex gap-1.5">
                        {tpl.tiers.slice(0, 5).map((t) => (
                          <span
                            key={t.id}
                            style={{ backgroundColor: t.color }}
                            className="w-6 h-6 rounded text-[10px] font-bold text-slate-950 flex items-center justify-center"
                          >
                            {t.label.slice(0, 2)}
                          </span>
                        ))}
                      </div>
                      <p className="text-xs text-slate-400 font-mono">
                        {tpl.items.length} items ready to rank
                      </p>
                    </div>
                  )}
                </div>

                <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                  <div className="space-y-2">
                    <div className="flex items-center gap-2 text-xs text-slate-400 tabular-nums">
                      <span>{tpl.category}</span>
                      <span aria-hidden="true">·</span>
                      <span>{tpl.items.length} items</span>
                      <span aria-hidden="true">·</span>
                      <span>{tpl.useCount} uses</span>
                    </div>

                    <h2 className="text-lg font-display font-semibold text-white leading-snug">
                      {tpl.title}
                    </h2>

                    {tpl.description && (
                      <p className="text-xs text-slate-400 line-clamp-2 leading-relaxed">
                        {tpl.description}
                      </p>
                    )}

                    {tpl.tags.length > 0 && (
                      <p className="text-[11px] text-slate-500 truncate">
                        {tpl.tags.join(' · ')}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center justify-between pt-3 border-t border-slate-800/80">
                    <span className="text-xs text-slate-400 truncate max-w-[140px]">
                      By {tpl.authorName}
                    </span>
                    <button
                      type="button"
                      onClick={() => onUseTemplate(tpl.slug)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-500 text-slate-950 hover:bg-amber-400 text-xs font-semibold whitespace-nowrap"
                    >
                      Use Template <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
