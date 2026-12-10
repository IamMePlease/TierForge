import { useEffect, useState } from 'react';
import { ArrowRight, Compass, FolderOpen, Plus } from 'lucide-react';
import { isSafeImageSrc } from '../lib/colorUtils.ts';
import type { PublicTemplate } from '../types/tier.ts';

interface LandingPageProps {
  onStartBlank: () => void;
  onExploreTemplates: () => void;
  onUseTemplate: (slug: string) => void;
  onOpenSaved: () => void;
}

export function LandingPage({
  onStartBlank,
  onExploreTemplates,
  onUseTemplate,
  onOpenSaved,
}: LandingPageProps) {
  const [featured, setFeatured] = useState<PublicTemplate[]>([]);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/templates?sort=popular')
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (!cancelled && json?.templates) {
          setFeatured((json.templates as PublicTemplate[]).slice(0, 3));
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="space-y-16 sm:space-y-20 pb-10">
      {/* 1. Hero Section — Asymmetric Split */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch pt-2 sm:pt-6">
        <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
          <div className="space-y-4">
            <p className="text-xs font-medium text-amber-400 tracking-wide">
              Desktop, keyboard & mobile touch tier builder
            </p>
            <h1 className="text-4xl sm:text-5xl font-display font-bold tracking-tight text-white leading-[1.08] text-balance">
              Build crisp tier lists with names, images, or both.
            </h1>
            <p className="text-base text-slate-300 leading-relaxed max-w-xl">
              Arrange cards by mouse drag, keyboard, or tap-to-move on touchscreens. Customize tier rows up to 500 characters, save directly in your browser, share read-only links, and export clean 2x PNG images.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <button
              type="button"
              onClick={onStartBlank}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-amber-500 text-slate-950 hover:bg-amber-400 font-semibold text-sm transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" /> Create a Tier List
            </button>
            <button
              type="button"
              onClick={onExploreTemplates}
              className="inline-flex items-center gap-1.5 px-4 py-3 rounded-xl bg-slate-900 border border-slate-800 hover:border-slate-600 text-sm font-medium text-slate-200 transition-colors whitespace-nowrap shrink-0"
            >
              <Compass className="w-4 h-4 text-amber-400" /> Explore Templates
            </button>
            <button
              type="button"
              onClick={onOpenSaved}
              className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-400 hover:text-white underline underline-offset-4 whitespace-nowrap shrink-0"
            >
              <FolderOpen className="w-4 h-4" /> Saved Browser Lists
            </button>
          </div>
        </div>

        {/* Right Visual Preview — Clean miniature board demonstrating Name, Image, and Image+Name boxes */}
        <div className="lg:col-span-6 flex">
          <div className="w-full rounded-2xl border border-slate-800 bg-slate-900/75 p-4 sm:p-5 flex flex-col justify-between gap-3">
            <div className="flex items-center justify-between pb-2 border-b border-slate-800">
              <div>
                <p className="text-sm font-display font-semibold text-white">
                  Studio Desk & Coffee Staples
                </p>
                <p className="text-xs text-slate-400">
                  Image tiles, name-only cards, and captioned boxes together
                </p>
              </div>
              <span className="text-xs font-mono text-slate-400 tabular-nums">2x PNG Ready</span>
            </div>

            <div className="space-y-2">
              {/* S Row */}
              <div className="flex items-stretch rounded-lg overflow-hidden border border-slate-800 bg-slate-950/90">
                <div className="w-16 sm:w-20 bg-red-500 text-slate-950 font-display font-bold text-lg flex items-center justify-center shrink-0">
                  S
                </div>
                <div className="p-2 flex flex-wrap gap-2 items-center">
                  {/* Image + Name tile */}
                  <div className="w-16 sm:w-20 rounded-lg overflow-hidden border border-slate-700 bg-slate-900">
                    <img
                      src="/src/assets/images/item_espresso_cortado_1796917236125.jpg"
                      alt="Cortado"
                      referrerPolicy="no-referrer"
                      className="w-full aspect-square object-cover"
                    />
                    <p className="text-[10px] font-medium text-center py-0.5 px-1 truncate text-slate-100">
                      Cortado
                    </p>
                  </div>
                  {/* Image-only tile */}
                  <div className="w-16 sm:w-20 rounded-lg overflow-hidden border border-slate-700 bg-slate-950">
                    <img
                      src="/src/assets/images/item_synth_analog_1796917237294.jpg"
                      alt="Analog Synth"
                      referrerPolicy="no-referrer"
                      className="w-full aspect-square object-cover"
                    />
                  </div>
                  {/* Name-only card */}
                  <div className="w-16 sm:w-20 aspect-square rounded-lg border border-white/15 bg-amber-900 text-amber-100 p-1.5 flex items-center justify-center text-center">
                    <span className="text-[11px] font-bold leading-tight">Flat White</span>
                  </div>
                </div>
              </div>

              {/* A Row */}
              <div className="flex items-stretch rounded-lg overflow-hidden border border-slate-800 bg-slate-950/90">
                <div className="w-16 sm:w-20 bg-orange-500 text-slate-950 font-display font-bold text-lg flex items-center justify-center shrink-0">
                  A
                </div>
                <div className="p-2 flex flex-wrap gap-2 items-center">
                  <div className="w-16 sm:w-20 rounded-lg overflow-hidden border border-slate-700 bg-slate-900">
                    <img
                      src="/src/assets/images/item_pour_over_1796917236250.jpg"
                      alt="V60 Pour Over"
                      referrerPolicy="no-referrer"
                      className="w-full aspect-square object-cover"
                    />
                    <p className="text-[10px] font-medium text-center py-0.5 px-1 truncate text-slate-100">
                      V60 Brew
                    </p>
                  </div>
                  <div className="w-16 sm:w-20 aspect-square rounded-lg border border-white/15 bg-teal-900 text-teal-100 p-1.5 flex items-center justify-center text-center">
                    <span className="text-[11px] font-bold leading-tight">Espresso Tonic</span>
                  </div>
                </div>
              </div>

              {/* B Row */}
              <div className="flex items-stretch rounded-lg overflow-hidden border border-slate-800 bg-slate-950/90">
                <div className="w-16 sm:w-20 bg-amber-500 text-slate-950 font-display font-bold text-xs px-1.5 py-2 flex items-center justify-center text-center shrink-0">
                  Solid Daily Picks
                </div>
                <div className="p-2 flex flex-wrap gap-2 items-center">
                  <div className="w-16 sm:w-20 rounded-lg overflow-hidden border border-slate-700 bg-slate-950">
                    <img
                      src="/src/assets/images/item_mech_keyboard_1796917237370.jpg"
                      alt="65% Keyboard"
                      referrerPolicy="no-referrer"
                      className="w-full aspect-square object-cover"
                    />
                  </div>
                  <div className="w-16 sm:w-20 aspect-square rounded-lg border border-white/15 bg-slate-800 text-slate-100 p-1.5 flex items-center justify-center text-center">
                    <span className="text-[11px] font-bold leading-tight">Nitro Cold Brew</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Capabilities — Asymmetric Bento Grid with Editorial Numbering */}
      <section className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 border-b border-slate-800 pb-4">
          <h2 className="text-2xl font-display font-bold text-white">
            Built for fast ranking without clutter
          </h2>
          <p className="text-xs text-slate-400">
            Every tool works immediately for guests and signed-in creators alike
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          <div className="md:col-span-2 rounded-2xl border border-slate-800 bg-slate-900/50 p-6 space-y-2">
            <h3 className="text-base font-display font-semibold text-white">
              01. Names, Images, or Both in Every Box
            </h3>
            <p className="text-sm text-slate-400 leading-relaxed">
              Create text-only colored cards when you do not want images, drop or paste pure image tiles with no text clutter, or pair images with captions and hover notes. Batch-drop multiple files or press Ctrl+V anywhere on the board.
            </p>
          </div>

          <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-6 space-y-2">
            <h3 className="text-base font-display font-semibold text-white">
              02. 500-Char Tier Labels
            </h3>
            <p className="text-sm text-slate-400 leading-relaxed">
              Multi-line tier names wrap cleanly and scale row height automatically, paired with hex color pickers and auto-contrast switching.
            </p>
          </div>

          <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-6 space-y-2">
            <h3 className="text-base font-display font-semibold text-white">
              03. Touch & Keyboard Ready
            </h3>
            <p className="text-sm text-slate-400 leading-relaxed">
              Drag with pointer, touch, or arrow keys, or tap an item and tap any tier row to move it cleanly on phones.
            </p>
          </div>

          <div className="md:col-span-2 rounded-2xl border border-slate-800 bg-slate-900/50 p-6 space-y-2">
            <h3 className="text-base font-display font-semibold text-white">
              04. Instant Local Auto-Save, Community Templates & 2x PNG Export
            </h3>
            <p className="text-sm text-slate-400 leading-relaxed">
              Guest edits auto-save in your browser with JSON backup export/import and read-only share links. When you want a clean image, export a 2x DPI PNG with zero UI controls or unranked bench items.
            </p>
          </div>
        </div>
      </section>

      {/* 3. Featured Community Templates */}
      {featured.length > 0 && (
        <section className="space-y-6">
          <div className="flex items-center justify-between border-b border-slate-800 pb-4">
            <div>
              <h2 className="text-2xl font-display font-bold text-white">
                Popular Public Templates
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Start ranking immediately with community-built boards
              </p>
            </div>
            <button
              type="button"
              onClick={onExploreTemplates}
              className="inline-flex items-center gap-1.5 text-sm font-medium text-amber-400 hover:text-amber-300 whitespace-nowrap"
            >
              Browse All <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {featured.map((tpl) => {
              const hasCover = isSafeImageSrc(tpl.coverUrl);
              return (
                <article
                  key={tpl.id}
                  className="rounded-2xl border border-slate-800 bg-slate-900/70 overflow-hidden flex flex-col"
                >
                  <div className="h-40 bg-slate-950 border-b border-slate-800 overflow-hidden">
                    {hasCover ? (
                      <img
                        src={tpl.coverUrl}
                        alt={tpl.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full p-4 flex items-center justify-center text-xs text-slate-500">
                        {tpl.items.length} items
                      </div>
                    )}
                  </div>
                  <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                    <div className="space-y-1.5">
                      <div className="flex items-center gap-2 text-xs text-slate-400 tabular-nums">
                        <span>{tpl.category}</span>
                        <span aria-hidden="true">·</span>
                        <span>{tpl.items.length} items</span>
                        <span aria-hidden="true">·</span>
                        <span>{tpl.useCount} uses</span>
                      </div>
                      <h3 className="text-base font-display font-semibold text-white">
                        {tpl.title}
                      </h3>
                      <p className="text-xs text-slate-400 line-clamp-2">{tpl.description}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onUseTemplate(tpl.slug)}
                      className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-4 rounded-xl bg-slate-800 hover:bg-amber-500 hover:text-slate-950 text-xs font-semibold text-white transition-colors"
                    >
                      Use Template <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}

      {/* 4. Quiet Footer */}
      <footer className="pt-8 border-t border-slate-800/80 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-slate-500">
        <div className="flex items-center gap-3">
          <span className="font-display font-semibold text-slate-200">TierForge Studio</span>
          <span aria-hidden="true">·</span>
          <span>Create, rank, share, and export</span>
        </div>
        <div className="flex flex-wrap items-center gap-5">
          <button type="button" onClick={onStartBlank} className="hover:text-slate-300">
            Create Board
          </button>
          <button type="button" onClick={onExploreTemplates} className="hover:text-slate-300">
            Explore Templates
          </button>
          <button type="button" onClick={onOpenSaved} className="hover:text-slate-300">
            Browser Saves
          </button>
        </div>
      </footer>
    </div>
  );
}
