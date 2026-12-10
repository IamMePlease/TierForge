import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { FolderOpen, LogIn, LogOut, Menu, Plus, X } from 'lucide-react';
import { SavedBrowserDrawer } from './components/SavedBrowserDrawer.tsx';
import { TierBoardWorkspace } from './components/TierBoardWorkspace.tsx';
import { ToastProvider, useToast } from './components/ToastProvider.tsx';
import {
  createBlankBoardState,
  createInitialBoardState,
  rankingRecordToBoardState,
  templateToBoardState,
} from './lib/defaultBoard.ts';
import { auth, authFetch, logOut, signInWithGoogle } from './lib/firebase.ts';
import {
  decompressBoardFromQueryParam,
  getLocalRanking,
  listLocalRankings,
} from './lib/localStorageStore.ts';
import { DashboardPage } from './pages/DashboardPage.tsx';
import { ExploreTemplatesPage } from './pages/ExploreTemplatesPage.tsx';
import type { LocalGuestRanking, PublicTemplate, TierBoardState } from './types/tier.ts';

type RouteView =
  | { kind: 'board' }
  | { kind: 'explore' }
  | { kind: 'template'; slug: string }
  | { kind: 'share'; shareId: string }
  | { kind: 'dashboard' };

function parseLocation(): RouteView {
  const path = window.location.pathname;
  if (path.startsWith('/explore')) return { kind: 'explore' };
  if (path.startsWith('/dashboard')) return { kind: 'dashboard' };
  const tplMatch = path.match(/^\/t\/([^/]+)\/?$/);
  if (tplMatch) return { kind: 'template', slug: decodeURIComponent(tplMatch[1]) };
  const shareMatch = path.match(/^\/s\/([^/]+)\/?$/);
  if (shareMatch) return { kind: 'share', shareId: decodeURIComponent(shareMatch[1]) };
  return { kind: 'board' };
}

function AppShell() {
  const { showToast } = useToast();
  const [route, setRoute] = useState<RouteView>(() => parseLocation());
  const [user, setUser] = useState<User | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [savedDrawerOpen, setSavedDrawerOpen] = useState(false);

  // Active Board State
  const [boardState, setBoardState] = useState<TierBoardState>(() => {
    const params = new URLSearchParams(window.location.search);
    const snap = params.get('snap');
    if (snap) {
      const decoded = decompressBoardFromQueryParam(snap);
      if (decoded) return decoded;
    }
    const existing = listLocalRankings().find((r) => r.localKey === 'custom-workspace');
    if (existing) return existing.state;
    return createInitialBoardState();
  });

  const [localKey, setLocalKey] = useState('custom-workspace');
  const [templateMeta, setTemplateMeta] = useState<PublicTemplate | null>(null);
  const [readOnlyMode, setReadOnlyMode] = useState(false);
  const [loadingRoute, setLoadingRoute] = useState(false);
  const [routeError, setRouteError] = useState('');
  const [activeShareId, setActiveShareId] = useState<string | null>(null);
  const [localResumeCandidate, setLocalResumeCandidate] = useState<LocalGuestRanking | null>(null);

  // Auth Listener + DB User Sync
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (nextUser) {
        try {
          await authFetch('/api/me');
        } catch {
          // ignore transient sync error
        }
      }
    });
    return () => unsub();
  }, []);

  const navigate = useCallback((to: string) => {
    window.history.pushState({}, '', to);
    setRoute(parseLocation());
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  useEffect(() => {
    const onPopState = () => setRoute(parseLocation());
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Load route-specific data (/t/:slug or /s/:shareId)
  useEffect(() => {
    let cancelled = false;

    if (route.kind === 'template') {
      setLoadingRoute(true);
      setRouteError('');
      setReadOnlyMode(false);
      setActiveShareId(null);

      (async () => {
        try {
          const headers: Record<string, string> = {};
          if (auth.currentUser) {
            headers.Authorization = `Bearer ${await auth.currentUser.getIdToken()}`;
          }
          const res = await fetch(`/api/templates/${encodeURIComponent(route.slug)}`, { headers });
          if (!res.ok) throw new Error('Template not found');
          const json = await res.json();
          if (cancelled) return;

          const tpl: PublicTemplate = json.template;
          setTemplateMeta(tpl);
          const key = `tpl:${tpl.slug}`;
          setLocalKey(key);

          const saved = getLocalRanking(key);
          if (saved && saved.rankedCount > 0) {
            setBoardState(saved.state);
            setLocalResumeCandidate(saved);
          } else {
            setBoardState(templateToBoardState(tpl));
            setLocalResumeCandidate(null);
          }
        } catch (err) {
          if (!cancelled) {
            setRouteError(err instanceof Error ? err.message : 'Failed to load template');
          }
        } finally {
          if (!cancelled) setLoadingRoute(false);
        }
      })();
    } else if (route.kind === 'share') {
      setLoadingRoute(true);
      setRouteError('');
      setTemplateMeta(null);
      setLocalResumeCandidate(null);

      (async () => {
        try {
          const headers: Record<string, string> = {};
          if (auth.currentUser) {
            headers.Authorization = `Bearer ${await auth.currentUser.getIdToken()}`;
          }
          const res = await fetch(`/api/rankings/${encodeURIComponent(route.shareId)}`, { headers });
          if (!res.ok) throw new Error('Shared ranking not found');
          const json = await res.json();
          if (cancelled) return;
          setActiveShareId(json.ranking.shareId);
          setBoardState(rankingRecordToBoardState(json.ranking));
          setReadOnlyMode(true);
        } catch (err) {
          if (!cancelled) {
            setRouteError(err instanceof Error ? err.message : 'Failed to load shared ranking');
          }
        } finally {
          if (!cancelled) setLoadingRoute(false);
        }
      })();
    } else if (route.kind === 'board') {
      setRouteError('');
      setReadOnlyMode(false);
      setLocalResumeCandidate(null);
    }

    return () => {
      cancelled = true;
    };
  }, [route]);

  const handleSignIn = async () => {
    try {
      await signInWithGoogle();
      showToast('Signed in with Google', 'success');
    } catch {
      showToast('Sign-in was cancelled or blocked', 'error');
    }
  };

  const handleSignOut = async () => {
    await logOut();
    showToast('Signed out', 'info');
  };

  const handleUseTemplate = (slug: string) => {
    fetch(`/api/templates/${encodeURIComponent(slug)}/use`, { method: 'POST' }).catch(() => {});
    navigate(`/t/${encodeURIComponent(slug)}`);
  };

  const navLinkClass = (active: boolean) =>
    `text-sm font-medium whitespace-nowrap shrink-0 transition-colors ${
      active
        ? 'text-amber-400 underline underline-offset-8 decoration-2'
        : 'text-slate-300 hover:text-white hover:underline underline-offset-8'
    }`;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      {/* Strict 3-Zone Top Navigation Bar */}
      <header className="sticky top-0 z-30 h-14 border-b border-slate-800/90 bg-slate-950/90 backdrop-blur-md">
        <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              setTemplateMeta(null);
              setLocalKey('custom-workspace');
              setReadOnlyMode(false);
              navigate('/');
            }}
            className="font-display text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0"
          >
            TierForge
          </a>

          {/* Zone 2: 4 Single-line Nav Links */}
          <nav className="hidden md:flex items-center gap-7">
            <a
              href="/"
              onClick={(e) => {
                e.preventDefault();
                setTemplateMeta(null);
                setLocalKey('custom-workspace');
                setReadOnlyMode(false);
                navigate('/');
              }}
              className={navLinkClass(route.kind === 'board')}
            >
              Board
            </a>
            <a
              href="/explore"
              onClick={(e) => {
                e.preventDefault();
                navigate('/explore');
              }}
              className={navLinkClass(route.kind === 'explore')}
            >
              Explore
            </a>
            <button
              type="button"
              onClick={() => setSavedDrawerOpen(true)}
              className="text-sm font-medium text-slate-300 hover:text-white hover:underline underline-offset-8 whitespace-nowrap shrink-0"
            >
              Saved
            </button>
            <a
              href="/dashboard"
              onClick={(e) => {
                e.preventDefault();
                navigate('/dashboard');
              }}
              className={navLinkClass(route.kind === 'dashboard')}
            >
              Dashboard
            </a>
          </nav>

          {/* Zone 3: 1 Primary Action */}
          <div className="flex items-center gap-2 shrink-0">
            {user ? (
              <button
                type="button"
                onClick={handleSignOut}
                className="hidden sm:inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-slate-900 border border-slate-700 hover:border-slate-500 text-xs font-medium text-slate-200 whitespace-nowrap shrink-0"
                title={`Signed in as ${user.email}`}
              >
                <span className="max-w-[120px] truncate">{user.displayName || user.email}</span>
                <LogOut className="w-3.5 h-3.5 text-slate-400" />
              </button>
            ) : (
              <button
                type="button"
                onClick={handleSignIn}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-amber-500 text-slate-950 hover:bg-amber-400 text-xs font-semibold whitespace-nowrap shrink-0"
              >
                <LogIn className="w-3.5 h-3.5" /> Sign In
              </button>
            )}

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Toggle navigation menu"
              className="md:hidden p-2 rounded-lg text-slate-300 hover:bg-slate-800"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Navigation Dropdown */}
        {mobileMenuOpen && (
          <div className="md:hidden border-b border-slate-800 bg-slate-950 px-4 py-3 flex flex-col gap-2">
            <button
              type="button"
              onClick={() => navigate('/')}
              className="text-left py-2 text-sm font-medium text-slate-200"
            >
              Board
            </button>
            <button
              type="button"
              onClick={() => navigate('/explore')}
              className="text-left py-2 text-sm font-medium text-slate-200"
            >
              Explore Templates
            </button>
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                setSavedDrawerOpen(true);
              }}
              className="text-left py-2 text-sm font-medium text-slate-200"
            >
              My Saved Browser Rankings
            </button>
            <button
              type="button"
              onClick={() => navigate('/dashboard')}
              className="text-left py-2 text-sm font-medium text-slate-200"
            >
              Dashboard
            </button>
            {user && (
              <button
                type="button"
                onClick={handleSignOut}
                className="text-left py-2 text-sm font-medium text-red-300"
              >
                Sign Out ({user.email})
              </button>
            )}
          </div>
        )}
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6">
        {loadingRoute ? (
          <div className="space-y-4">
            <div className="h-14 rounded-2xl bg-slate-900/60 border border-slate-800 animate-pulse" />
            <div className="h-96 rounded-2xl bg-slate-900/60 border border-slate-800 animate-pulse" />
          </div>
        ) : routeError ? (
          <div className="max-w-lg mx-auto my-12 rounded-2xl border border-red-900/70 bg-red-950/40 p-6 text-center space-y-3">
            <p className="text-base font-semibold text-red-100">{routeError}</p>
            <button
              type="button"
              onClick={() => navigate('/explore')}
              className="px-4 py-2 rounded-xl bg-amber-500 text-slate-950 text-xs font-semibold"
            >
              Browse Public Templates
            </button>
          </div>
        ) : route.kind === 'explore' ? (
          <ExploreTemplatesPage onUseTemplate={handleUseTemplate} />
        ) : route.kind === 'dashboard' ? (
          <DashboardPage
            isSignedIn={Boolean(user)}
            userEmail={user?.email ?? ''}
            userName={user?.displayName ?? ''}
            onSignIn={handleSignIn}
            onOpenTemplate={handleUseTemplate}
            onOpenRanking={(shareId) => navigate(`/s/${shareId}`)}
            onOpenSavedDrawer={() => setSavedDrawerOpen(true)}
          />
        ) : (
          <div className="space-y-4">
            {/* Contextual Sub-Banner for Board / Template / Read-Only */}
            {route.kind === 'board' && (
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
                <span>
                  Auto-saved locally in browser · Paste images anytime with Ctrl+V
                </span>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setSavedDrawerOpen(true)}
                    className="inline-flex items-center gap-1.5 text-slate-300 hover:text-white"
                  >
                    <FolderOpen className="w-3.5 h-3.5" /> Saved Browser Rankings
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setTemplateMeta(null);
                      setLocalKey(`custom-${Date.now()}`);
                      setBoardState(createBlankBoardState());
                      showToast('Started a fresh blank board', 'info');
                    }}
                    className="inline-flex items-center gap-1 text-amber-400 hover:text-amber-300 font-medium"
                  >
                    <Plus className="w-3.5 h-3.5" /> New Blank Board
                  </button>
                </div>
              </div>
            )}

            {route.kind === 'template' && templateMeta && (
              <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 rounded-xl bg-slate-900/70 border border-slate-800 text-xs">
                <div className="flex flex-wrap items-center gap-2 text-slate-300">
                  <span className="font-semibold text-white">Template by {templateMeta.authorName}</span>
                  <span aria-hidden="true">·</span>
                  <span>{templateMeta.category}</span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">{templateMeta.useCount} uses</span>
                </div>
                {localResumeCandidate && (
                  <div className="flex items-center gap-2">
                    <span className="text-emerald-400">Restored your local browser progress</span>
                    <button
                      type="button"
                      onClick={() => {
                        setBoardState(templateToBoardState(templateMeta));
                        setLocalResumeCandidate(null);
                        showToast('Reset template to original layout', 'info');
                      }}
                      className="text-slate-300 underline hover:text-white"
                    >
                      Reset to Template
                    </button>
                  </div>
                )}
              </div>
            )}

            {route.kind === 'share' && (
              <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-100">
                <span>Viewing a read-only shared ranking snapshot.</span>
                <button
                  type="button"
                  onClick={() => {
                    setReadOnlyMode(false);
                    setLocalKey(`remix-${Date.now()}`);
                    navigate('/');
                    showToast('Loaded ranking into your editable board', 'success');
                  }}
                  className="font-semibold text-amber-300 hover:text-amber-200 underline"
                >
                  Open Editable Copy
                </button>
              </div>
            )}

            <TierBoardWorkspace
              initialState={boardState}
              localKey={localKey}
              templateMeta={templateMeta}
              readOnly={readOnlyMode}
              isSignedIn={Boolean(user)}
              activeShareId={activeShareId}
              onSignIn={handleSignIn}
              onRemixReadOnly={(s) => {
                setBoardState(s);
                setReadOnlyMode(false);
                setLocalKey(`remix-${Date.now()}`);
                navigate('/');
                showToast('Loaded ranking into your editable board', 'success');
              }}
              onTemplateUpdated={(tpl) => {
                setTemplateMeta(tpl);
                navigate(`/t/${tpl.slug}`);
              }}
            />
          </div>
        )}
      </main>

      <SavedBrowserDrawer
        open={savedDrawerOpen}
        onClose={() => setSavedDrawerOpen(false)}
        onLoadLocalRanking={(rec) => {
          setTemplateMeta(null);
          setLocalKey(rec.localKey);
          setBoardState(rec.state);
          setReadOnlyMode(false);
          navigate('/');
          showToast(`Loaded "${rec.title}" from browser storage`, 'success');
        }}
      />
    </div>
  );
}

export default function App() {
  return (
    <ToastProvider>
      <AppShell />
    </ToastProvider>
  );
}
