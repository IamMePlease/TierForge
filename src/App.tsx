import { useCallback, useEffect, useState } from 'react';
import { FolderOpen, LogIn, LogOut, Menu, Plus, X } from 'lucide-react';
import { AuthModal } from './components/AuthModal.tsx';
import { SavedBrowserDrawer } from './components/SavedBrowserDrawer.tsx';
import { TierBoardWorkspace } from './components/TierBoardWorkspace.tsx';
import { ToastProvider, useToast } from './components/ToastProvider.tsx';
import {
  getAuthToken,
  logoutAccount,
  subscribeAuth,
} from './lib/authClient.ts';
import {
  createBlankBoardState,
  createInitialBoardState,
  rankingRecordToBoardState,
  templateToBoardState,
} from './lib/defaultBoard.ts';
import {
  decompressBoardFromQueryParam,
  getLocalRanking,
  listLocalRankings,
} from './lib/localStorageStore.ts';
import { DashboardPage } from './pages/DashboardPage.tsx';
import { ExploreTemplatesPage } from './pages/ExploreTemplatesPage.tsx';
import { LandingPage } from './pages/LandingPage.tsx';
import type { AuthUser, LocalGuestRanking, PublicTemplate, TierBoardState } from './types/tier.ts';

type RouteView =
  | { kind: 'landing' }
  | { kind: 'board' }
  | { kind: 'explore' }
  | { kind: 'template'; slug: string }
  | { kind: 'share'; shareId: string }
  | { kind: 'dashboard' };

function parseLocation(): RouteView {
  const path = window.location.pathname;
  const params = new URLSearchParams(window.location.search);
  if (params.has('snap')) return { kind: 'board' };
  if (path.startsWith('/create') || path.startsWith('/board')) return { kind: 'board' };
  if (path.startsWith('/explore')) return { kind: 'explore' };
  if (path.startsWith('/dashboard')) return { kind: 'dashboard' };
  const tplMatch = path.match(/^\/t\/([^/]+)\/?$/);
  if (tplMatch) return { kind: 'template', slug: decodeURIComponent(tplMatch[1]) };
  const shareMatch = path.match(/^\/s\/([^/]+)\/?$/);
  if (shareMatch) return { kind: 'share', shareId: decodeURIComponent(shareMatch[1]) };
  return { kind: 'landing' };
}

function AppShell() {
  const { showToast } = useToast();
  const [route, setRoute] = useState<RouteView>(() => parseLocation());
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [savedDrawerOpen, setSavedDrawerOpen] = useState(false);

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

  useEffect(() => {
    return subscribeAuth((u) => setUser(u));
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

  useEffect(() => {
    let cancelled = false;

    if (route.kind === 'template') {
      setLoadingRoute(true);
      setRouteError('');
      setReadOnlyMode(false);
      setActiveShareId(null);

      (async () => {
        try {
          const token = getAuthToken();
          const headers: Record<string, string> = {};
          if (token) headers.Authorization = `Bearer ${token}`;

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
          const token = getAuthToken();
          const headers: Record<string, string> = {};
          if (token) headers.Authorization = `Bearer ${token}`;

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
    } else {
      setRouteError('');
    }

    return () => {
      cancelled = true;
    };
  }, [route]);

  const openSignInModal = useCallback(() => {
    setAuthModalOpen(true);
  }, []);

  const handleSignOut = async () => {
    await logoutAccount();
    showToast('Signed out', 'info');
  };

  const handleUseTemplate = (slug: string) => {
    fetch(`/api/templates/${encodeURIComponent(slug)}/use`, { method: 'POST' }).catch(() => {});
    navigate(`/t/${encodeURIComponent(slug)}`);
  };

  // Creating a tier list always starts a fresh blank board under a new local
  // key. It must never reload the saved 'custom-workspace' ranking, and the
  // unique key stops autosave from overwriting that existing list. Saved
  // lists are reopened through the Saved drawer instead.
  const handleCreateBoard = () => {
    setTemplateMeta(null);
    setReadOnlyMode(false);
    setLocalKey(`custom-${Date.now()}`);
    setBoardState(createBlankBoardState());
    navigate('/create');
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
          {/* Zone 1: Brand Wordmark -> Landing Page */}
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              navigate('/');
            }}
            className="font-display text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0"
          >
            TierForge
          </a>

          {/* Zone 2: 4 Single-line Nav Links */}
          <nav className="hidden md:flex items-center gap-7">
            <a
              href="/create"
              onClick={(e) => {
                e.preventDefault();
                handleCreateBoard();
              }}
              className={navLinkClass(route.kind === 'board')}
            >
              Create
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
                <span className="max-w-[120px] truncate">@{user.username}</span>
                <LogOut className="w-3.5 h-3.5 text-slate-400" />
              </button>
            ) : (
              <button
                type="button"
                onClick={openSignInModal}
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
              Home
            </button>
            <button
              type="button"
              onClick={() => handleCreateBoard()}
              className="text-left py-2 text-sm font-medium text-slate-200"
            >
              Create Tier List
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
                Sign Out (@{user.username})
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
        ) : route.kind === 'landing' ? (
          <LandingPage
            onStartBlank={() => handleCreateBoard()}
            onExploreTemplates={() => navigate('/explore')}
            onUseTemplate={handleUseTemplate}
            onOpenSaved={() => setSavedDrawerOpen(true)}
          />
        ) : route.kind === 'explore' ? (
          <ExploreTemplatesPage onUseTemplate={handleUseTemplate} />
        ) : route.kind === 'dashboard' ? (
          <DashboardPage
            isSignedIn={Boolean(user)}
            userEmail={user?.email ?? ''}
            username={user?.username ?? ''}
            onSignIn={openSignInModal}
            onOpenTemplate={handleUseTemplate}
            onOpenRanking={(shareId) => navigate(`/s/${shareId}`)}
            onOpenSavedDrawer={() => setSavedDrawerOpen(true)}
          />
        ) : (
          <div className="space-y-4">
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
                      handleCreateBoard();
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
                    navigate('/create');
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
              onSignIn={openSignInModal}
              onRemixReadOnly={(s) => {
                setBoardState(s);
                setReadOnlyMode(false);
                setLocalKey(`remix-${Date.now()}`);
                navigate('/create');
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
          navigate('/create');
          showToast(`Loaded "${rec.title}" from browser storage`, 'success');
        }}
      />

      <AuthModal
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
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
