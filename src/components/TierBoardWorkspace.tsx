import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  closestCenter,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import { SortableContext, arrayMove, rectSortingStrategy, sortableKeyboardCoordinates } from '@dnd-kit/sortable';
import {
  BarChart3,
  Cloud,
  Download,
  Globe,
  Plus,
  Redo2,
  Search,
  Share2,
  SlidersHorizontal,
  Undo2,
  X,
} from 'lucide-react';
import { authFetch } from '../lib/authClient.ts';
import { saveLocalRanking } from '../lib/localStorageStore.ts';
import { useBoardHistory } from '../lib/useBoardHistory.ts';
import type {
  ConsensusItemStat,
  PublicTemplate,
  TierBoardState,
  TierItem,
  TierRow,
} from '../types/tier.ts';
import { AddEditItemModal, uploadImageFileToServer } from './AddEditItemModal.tsx';
import { ConsensusModal } from './ConsensusModal.tsx';
import { CustomizeDrawer } from './CustomizeDrawer.tsx';
import { ItemTile } from './ItemTile.tsx';
import { PublishTemplateModal } from './PublishTemplateModal.tsx';
import { ShareExportModal } from './ShareExportModal.tsx';
import { TierEditModal } from './TierEditModal.tsx';
import { TierRowView } from './TierRowView.tsx';
import { useToast } from './ToastProvider.tsx';

interface TierBoardWorkspaceProps {
  initialState: TierBoardState;
  localKey: string;
  templateMeta?: PublicTemplate | null;
  readOnly?: boolean;
  isSignedIn: boolean;
  activeShareId?: string | null;
  onSignIn: () => void | Promise<void>;
  onRemixReadOnly?: (state: TierBoardState) => void;
  onTemplateUpdated?: (tpl: PublicTemplate) => void;
}

function findContainer(placements: Record<string, string[]>, id: string): string | null {
  if (id in placements) return id;
  for (const [containerId, ids] of Object.entries(placements)) {
    if (ids.includes(id)) return containerId;
  }
  return null;
}

export function TierBoardWorkspace({
  initialState,
  localKey,
  templateMeta = null,
  readOnly = false,
  isSignedIn,
  activeShareId = null,
  onSignIn,
  onRemixReadOnly,
  onTemplateUpdated,
}: TierBoardWorkspaceProps) {
  const { showToast } = useToast();
  const { state, canUndo, canRedo, setState, recordPastSnapshot, resetBoard, undo, redo } =
    useBoardHistory(initialState);

  const [activeDragId, setActiveDragId] = useState<string | null>(null);
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [benchSearch, setBenchSearch] = useState('');
  const [quickAddName, setQuickAddName] = useState('');
  const [benchDragOver, setBenchDragOver] = useState(false);

  // Modals & Drawers
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const [addItemOpen, setAddItemOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<TierItem | null>(null);
  const [editingTier, setEditingTier] = useState<TierRow | null>(null);
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [publishModalOpen, setPublishModalOpen] = useState(false);
  const [consensusOpen, setConsensusOpen] = useState(false);

  // Cloud Sync & Consensus
  const [cloudShareId, setCloudShareId] = useState<string | null>(activeShareId);
  const [syncingCloud, setSyncingCloud] = useState(false);
  const [consensusData, setConsensusData] = useState<{
    sampleSize: number;
    items: Record<string, ConsensusItemStat>;
  } | null>(null);
  const [showConsensusBadges, setShowConsensusBadges] = useState(false);

  // Sync external initialState swaps (e.g., loading a saved ranking or template)
  const lastInitialRef = useRef(initialState);
  useEffect(() => {
    if (lastInitialRef.current !== initialState) {
      lastInitialRef.current = initialState;
      resetBoard(initialState);
      setSelectedItemId(null);
    }
  }, [initialState, resetBoard]);

  // Auto-save to browser localStorage on every non-readonly change
  const autoSaveTimer = useRef<number | null>(null);
  const isFirstRender = useRef(true);
  useEffect(() => {
    if (readOnly) return;
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }
    if (autoSaveTimer.current) clearTimeout(autoSaveTimer.current);
    autoSaveTimer.current = window.setTimeout(() => {
      saveLocalRanking({
        localKey,
        templateId: templateMeta?.id ?? null,
        templateSlug: templateMeta?.slug ?? null,
        state,
      });
    }, 320);
    return () => {
      if (autoSaveTimer.current) clearTimeout(autoSaveTimer.current);
    };
  }, [state, localKey, templateMeta?.id, templateMeta?.slug, readOnly]);

  // Load consensus if viewing a template
  useEffect(() => {
    if (!templateMeta?.slug) return;
    let cancelled = false;
    fetch(`/api/templates/${templateMeta.slug}/consensus`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!cancelled && data) setConsensusData(data);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [templateMeta?.slug]);

  // Keyboard shortcuts: Ctrl+Z / Ctrl+Shift+Z / Escape
  useEffect(() => {
    if (readOnly) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInput =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.tagName === 'SELECT' ||
        target?.isContentEditable;
      if (e.key === 'Escape') {
        setSelectedItemId(null);
        return;
      }
      if (isInput) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) {
          redo();
        } else {
          undo();
        }
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        redo();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [readOnly, undo, redo]);

  // Global clipboard image paste onto board (when Add modal isn't open)
  const addItemsToBench = useCallback(
    (newItems: TierItem[]) => {
      setState((prev) => {
        const nextItems = { ...prev.items };
        const nextBench = [...(prev.placements.bench ?? [])];
        for (const item of newItems) {
          nextItems[item.id] = item;
          nextBench.push(item.id);
        }
        return {
          ...prev,
          items: nextItems,
          placements: { ...prev.placements, bench: nextBench },
        };
      });
    },
    [setState],
  );

  useEffect(() => {
    if (readOnly || addItemOpen || editingItem) return;
    const onPaste = async (e: ClipboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.tagName === 'INPUT' || target?.tagName === 'TEXTAREA') return;
      const files = Array.from(e.clipboardData?.files ?? []).filter((f) =>
        f.type.startsWith('image/'),
      );
      if (files.length === 0) return;
      e.preventDefault();
      showToast(`Uploading ${files.length} pasted image(s)...`, 'info');
      const created: TierItem[] = [];
      for (const f of files) {
        const url = await uploadImageFileToServer(f);
        created.push({
          id: `item-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          name: f.name.replace(/\.[^/.]+$/, '').slice(0, 60) || 'Pasted Image',
          kind: 'image',
          imageUrl: url,
        });
      }
      addItemsToBench(created);
      showToast(`Added ${created.length} pasted image(s) to bench`, 'success');
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [readOnly, addItemOpen, editingItem, addItemsToBench, showToast]);

  // DnD Sensors: Pointer + Touch + Keyboard
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 140, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const dragSnapshotRef = useRef<TierBoardState | null>(null);

  const handleDragStart = (event: DragStartEvent) => {
    setActiveDragId(String(event.active.id));
    dragSnapshotRef.current = state;
  };

  const handleDragOver = (event: DragOverEvent) => {
    const { active, over } = event;
    if (!over) return;
    const activeId = String(active.id);
    const overId = String(over.id);
    if (activeId === overId) return;

    setState((prev) => {
      const sourceContainer = findContainer(prev.placements, activeId);
      const destContainer = findContainer(prev.placements, overId);
      if (!sourceContainer || !destContainer || sourceContainer === destContainer) {
        return prev;
      }

      const sourceItems = [...(prev.placements[sourceContainer] ?? [])];
      const destItems = [...(prev.placements[destContainer] ?? [])];
      const fromIndex = sourceItems.indexOf(activeId);
      if (fromIndex === -1) return prev;
      sourceItems.splice(fromIndex, 1);

      const overIndex = destItems.indexOf(overId);
      const insertAt = overIndex >= 0 ? overIndex : destItems.length;
      destItems.splice(insertAt, 0, activeId);

      return {
        ...prev,
        placements: {
          ...prev.placements,
          [sourceContainer]: sourceItems,
          [destContainer]: destItems,
        },
      };
    }, false);
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    setActiveDragId(null);
    const beforeState = dragSnapshotRef.current;
    dragSnapshotRef.current = null;

    if (!over) {
      if (beforeState) setState(beforeState, false);
      return;
    }

    const activeId = String(active.id);
    const overId = String(over.id);

    setState((prev) => {
      const sourceContainer = findContainer(prev.placements, activeId);
      const destContainer = findContainer(prev.placements, overId);
      if (!sourceContainer || !destContainer) return prev;

      if (sourceContainer === destContainer) {
        const list = prev.placements[sourceContainer] ?? [];
        const oldIdx = list.indexOf(activeId);
        const newIdx = list.indexOf(overId);
        if (oldIdx !== -1 && newIdx !== -1 && oldIdx !== newIdx) {
          const reordered = arrayMove(list, oldIdx, newIdx);
          return {
            ...prev,
            placements: { ...prev.placements, [sourceContainer]: reordered },
          };
        }
      }
      return prev;
    }, false);

    if (beforeState) {
      recordPastSnapshot(beforeState);
    }
  };

  // Better deterministic DnD history: apply move cleanly if placements changed
  const handleSelectItemForMove = (itemId: string) => {
    setSelectedItemId((prev) => (prev === itemId ? null : itemId));
  };

  const moveSelectedToContainer = (destContainerId: string) => {
    if (!selectedItemId) return;
    setState((prev) => {
      const source = findContainer(prev.placements, selectedItemId);
      if (!source || source === destContainerId) return prev;
      const nextPlacements = { ...prev.placements };
      nextPlacements[source] = (nextPlacements[source] ?? []).filter((id) => id !== selectedItemId);
      nextPlacements[destContainerId] = [...(nextPlacements[destContainerId] ?? []), selectedItemId];
      return { ...prev, placements: nextPlacements };
    });
    setSelectedItemId(null);
  };

  // Tier CRUD handlers
  const handleSaveTier = (updated: TierRow) => {
    setState((prev) => ({
      ...prev,
      tiers: prev.tiers.map((t) => (t.id === updated.id ? updated : t)),
    }));
    showToast('Updated tier row', 'success');
  };

  const handleAddTierRow = () => {
    const newId = `tier-${Date.now()}`;
    setState((prev) => ({
      ...prev,
      tiers: [
        ...prev.tiers,
        { id: newId, label: 'New Tier', color: '#6366F1', textColorMode: 'auto' },
      ],
      placements: { ...prev.placements, [newId]: [] },
    }));
    showToast('Added new tier row', 'success');
  };

  const handleDuplicateTier = (tierId: string) => {
    setState((prev) => {
      const idx = prev.tiers.findIndex((t) => t.id === tierId);
      if (idx === -1) return prev;
      const source = prev.tiers[idx];
      const copyId = `tier-${Date.now()}`;
      const nextTiers = [...prev.tiers];
      nextTiers.splice(idx + 1, 0, {
        ...source,
        id: copyId,
        label: `${source.label} (Copy)`.slice(0, 500),
      });
      return {
        ...prev,
        tiers: nextTiers,
        placements: { ...prev.placements, [copyId]: [] },
      };
    });
    showToast('Duplicated tier row', 'success');
  };

  const handleClearTier = (tierId: string) => {
    setState((prev) => {
      const itemsInTier = prev.placements[tierId] ?? [];
      if (itemsInTier.length === 0) return prev;
      return {
        ...prev,
        placements: {
          ...prev.placements,
          [tierId]: [],
          bench: [...(prev.placements.bench ?? []), ...itemsInTier],
        },
      };
    });
    showToast('Cleared tier items back to bench', 'info');
  };

  const handleDeleteTier = (tierId: string, deleteItemsInside: boolean) => {
    setState((prev) => {
      if (prev.tiers.length <= 1) return prev;
      const itemsInTier = prev.placements[tierId] ?? [];
      const nextPlacements = { ...prev.placements };
      delete nextPlacements[tierId];
      const nextItems = { ...prev.items };

      if (deleteItemsInside) {
        for (const id of itemsInTier) {
          delete nextItems[id];
        }
      } else {
        nextPlacements.bench = [...(nextPlacements.bench ?? []), ...itemsInTier];
      }

      return {
        ...prev,
        tiers: prev.tiers.filter((t) => t.id !== tierId),
        items: nextItems,
        placements: nextPlacements,
      };
    });
    showToast('Deleted tier row', 'info');
  };

  const handleMoveTier = (tierId: string, dir: -1 | 1) => {
    setState((prev) => {
      const idx = prev.tiers.findIndex((t) => t.id === tierId);
      const target = idx + dir;
      if (idx === -1 || target < 0 || target >= prev.tiers.length) return prev;
      return {
        ...prev,
        tiers: arrayMove(prev.tiers, idx, target),
      };
    });
  };

  const handleUpdateItem = (updated: TierItem) => {
    setState((prev) => ({
      ...prev,
      items: { ...prev.items, [updated.id]: updated },
    }));
  };

  const handleDuplicateItem = (item: TierItem) => {
    const newId = `item-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setState((prev) => ({
      ...prev,
      items: { ...prev.items, [newId]: { ...item, id: newId, name: `${item.name} (Copy)` } },
      placements: { ...prev.placements, bench: [...(prev.placements.bench ?? []), newId] },
    }));
    showToast('Duplicated item box to bench', 'success');
  };

  const handleDeleteItem = (itemId: string) => {
    setState((prev) => {
      const nextItems = { ...prev.items };
      delete nextItems[itemId];
      const nextPlacements: Record<string, string[]> = {};
      for (const [key, list] of Object.entries(prev.placements)) {
        nextPlacements[key] = list.filter((id) => id !== itemId);
      }
      return { ...prev, items: nextItems, placements: nextPlacements };
    });
    if (selectedItemId === itemId) setSelectedItemId(null);
    showToast('Deleted item box', 'info');
  };

  const handleQuickAddTextItem = (e: React.FormEvent) => {
    e.preventDefault();
    const label = quickAddName.trim();
    if (!label) return;
    const item: TierItem = {
      id: `item-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: label.slice(0, 80),
      kind: 'text',
      bgColor: '#1E293B',
      textColor: '#F8FAFC',
    };
    addItemsToBench([item]);
    setQuickAddName('');
    showToast(`Added "${item.name}" to bench`, 'success');
  };

  const handleSyncToCloud = async () => {
    if (!isSignedIn) {
      await onSignIn();
      return;
    }
    setSyncingCloud(true);
    try {
      const payload = {
        templateId: templateMeta?.id ?? null,
        templateSlug: templateMeta?.slug ?? null,
        title: state.boardConfig.title || 'My Tier List',
        subtitle: state.boardConfig.subtitle || '',
        boardConfig: state.boardConfig,
        tiers: state.tiers,
        items: Object.values(state.items),
        placements: state.placements,
        isPublic: true,
      };
      const res = cloudShareId
        ? await authFetch(`/api/rankings/${cloudShareId}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          })
        : await authFetch('/api/rankings', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          });
      if (!res.ok) throw new Error('Sync failed');
      const json = await res.json();
      setCloudShareId(json.ranking.shareId);
      showToast('Synced ranking to your account', 'success');
    } catch {
      showToast('Could not sync to account', 'error');
    } finally {
      setSyncingCloud(false);
    }
  };

  const { setNodeRef: setBenchDropRef, isOver: isBenchOver } = useDroppable({
    id: 'bench',
    disabled: readOnly,
  });

  const benchIds = state.placements.bench ?? [];
  const filteredBenchIds = useMemo(() => {
    const q = benchSearch.trim().toLowerCase();
    if (!q) return benchIds;
    return benchIds.filter((id) => {
      const item = state.items[id];
      if (!item) return false;
      return (
        item.name.toLowerCase().includes(q) ||
        (item.note && item.note.toLowerCase().includes(q))
      );
    });
  }, [benchIds, benchSearch, state.items]);

  const boardThemeWrapper =
    state.boardConfig.boardTheme === 'light'
      ? 'bg-white text-slate-900 border-slate-200'
      : state.boardConfig.boardTheme === 'black'
        ? 'bg-black text-zinc-100 border-zinc-800'
        : 'bg-slate-950 text-slate-100 border-slate-800';

  const activeDragItem = activeDragId ? state.items[activeDragId] : null;
  const selectedItem = selectedItemId ? state.items[selectedItemId] : null;

  return (
    <div className="space-y-4">
      {/* Workspace Action Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 p-3 rounded-2xl bg-slate-900/90 border border-slate-800">
        <div className="flex flex-wrap items-center gap-2">
          {!readOnly ? (
            <>
              <button
                type="button"
                disabled={!canUndo}
                onClick={undo}
                title="Undo (Ctrl+Z)"
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 hover:border-slate-600 text-xs font-medium text-slate-200 disabled:opacity-40 whitespace-nowrap"
              >
                <Undo2 className="w-3.5 h-3.5" /> Undo
              </button>
              <button
                type="button"
                disabled={!canRedo}
                onClick={redo}
                title="Redo (Ctrl+Shift+Z)"
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 hover:border-slate-600 text-xs font-medium text-slate-200 disabled:opacity-40 whitespace-nowrap"
              >
                <Redo2 className="w-3.5 h-3.5" /> Redo
              </button>
              <button
                type="button"
                onClick={() => setCustomizeOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 hover:border-slate-600 text-xs font-medium text-slate-200 whitespace-nowrap"
              >
                <SlidersHorizontal className="w-3.5 h-3.5 text-amber-400" /> Customize
              </button>
              <button
                type="button"
                onClick={handleAddTierRow}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 hover:border-slate-600 text-xs font-medium text-slate-200 whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" /> Add Tier
              </button>
              <button
                type="button"
                onClick={() => {
                  setEditingItem(null);
                  setAddItemOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-500 text-slate-950 hover:bg-amber-400 text-xs font-semibold whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" /> Add Item Box
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => onRemixReadOnly?.(state)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-500 text-slate-950 hover:bg-amber-400 text-xs font-semibold whitespace-nowrap"
            >
              Remix in Editor
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {templateMeta && (
            <button
              type="button"
              onClick={() => setConsensusOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 hover:border-slate-600 text-xs font-medium text-slate-200 whitespace-nowrap"
            >
              <BarChart3 className="w-3.5 h-3.5 text-amber-400" /> Consensus
            </button>
          )}

          {!readOnly && (
            <>
              <button
                type="button"
                disabled={syncingCloud}
                onClick={handleSyncToCloud}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 hover:border-slate-600 text-xs font-medium text-slate-200 whitespace-nowrap"
              >
                <Cloud className="w-3.5 h-3.5 text-emerald-400" />
                {syncingCloud ? 'Syncing...' : isSignedIn ? 'Sync to Account' : 'Cloud Sync'}
              </button>
              <button
                type="button"
                onClick={() => setPublishModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 hover:border-slate-600 text-xs font-medium text-slate-200 whitespace-nowrap"
              >
                <Globe className="w-3.5 h-3.5" />
                {templateMeta?.isOwner ? 'Update Template' : 'Publish Template'}
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() => setShareModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 text-slate-950 hover:bg-white text-xs font-semibold whitespace-nowrap"
          >
            <Share2 className="w-3.5 h-3.5" />
            <Download className="w-3.5 h-3.5" />
            Export / Share
          </button>
        </div>
      </div>

      {/* Main Board + Unranked Bench inside DnD Context */}
      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragStart={handleDragStart}
        onDragOver={handleDragOver}
        onDragEnd={handleDragEnd}
      >
        {/* Tier Board Canvas Container */}
        <div className={`rounded-2xl border p-3 sm:p-5 space-y-3 transition-colors ${boardThemeWrapper}`}>
          {state.boardConfig.showHeader && (
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 pb-2">
              <div className="min-w-0">
                <h1 className="text-xl sm:text-2xl font-display font-bold tracking-tight text-balance">
                  {state.boardConfig.title || 'Untitled Tier List'}
                </h1>
                {state.boardConfig.subtitle && (
                  <p
                    className={`text-xs sm:text-sm mt-0.5 ${
                      state.boardConfig.boardTheme === 'light'
                        ? 'text-slate-600'
                        : 'text-slate-400'
                    }`}
                  >
                    {state.boardConfig.subtitle}
                  </p>
                )}
              </div>
              <div
                className={`text-xs font-mono tabular-nums shrink-0 ${
                  state.boardConfig.boardTheme === 'light' ? 'text-slate-500' : 'text-slate-400'
                }`}
              >
                {Object.keys(state.items).length - benchIds.length} / {Object.keys(state.items).length} ranked
              </div>
            </div>
          )}

          <div className="space-y-1.5">
            {state.tiers.map((tier, idx) => (
              <TierRowView
                key={tier.id}
                tier={tier}
                index={idx}
                totalTiers={state.tiers.length}
                itemIds={state.placements[tier.id] ?? []}
                items={state.items}
                config={state.boardConfig}
                selectedItemId={selectedItemId}
                readOnly={readOnly}
                consensusMap={showConsensusBadges ? consensusData?.items : null}
                onSelectItemForMove={handleSelectItemForMove}
                onMoveSelectedToTier={moveSelectedToContainer}
                onEditItem={(item) => setEditingItem(item)}
                onEditTier={(t) => setEditingTier(t)}
                onMoveTierUp={(id) => handleMoveTier(id, -1)}
                onMoveTierDown={(id) => handleMoveTier(id, 1)}
              />
            ))}
          </div>
        </div>

        {/* Unranked Bench (hidden in readOnly shared view unless items remain) */}
        {(!readOnly || benchIds.length > 0) && (
          <section
            onDragOver={(e) => {
              if (!readOnly && e.dataTransfer.types.includes('Files')) {
                e.preventDefault();
                setBenchDragOver(true);
              }
            }}
            onDragLeave={() => setBenchDragOver(false)}
            onDrop={async (e) => {
              if (readOnly) return;
              const files = Array.from(e.dataTransfer.files).filter((f) =>
                f.type.startsWith('image/'),
              );
              if (files.length === 0) return;
              e.preventDefault();
              setBenchDragOver(false);
              showToast(`Uploading ${files.length} image(s)...`, 'info');
              const created: TierItem[] = [];
              for (const f of files) {
                const url = await uploadImageFileToServer(f);
                created.push({
                  id: `item-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
                  name: f.name.replace(/\.[^/.]+$/, '').slice(0, 60) || 'Item',
                  kind: 'image',
                  imageUrl: url,
                });
              }
              addItemsToBench(created);
              showToast(`Added ${created.length} image(s) to bench`, 'success');
            }}
            className={`rounded-2xl border p-4 space-y-3 transition-colors ${
              benchDragOver
                ? 'border-amber-400 bg-amber-500/10'
                : 'border-slate-800 bg-slate-900/75'
            }`}
          >
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <h2 className="text-sm font-display font-semibold text-white">Unranked Bench</h2>
                <span className="text-xs font-mono text-slate-400 tabular-nums">
                  {benchIds.length} items
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {/* Search filter for large templates */}
                <div className="relative flex-1 sm:flex-initial">
                  <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="search"
                    value={benchSearch}
                    onChange={(e) => setBenchSearch(e.target.value)}
                    placeholder="Filter bench..."
                    className="w-full sm:w-44 rounded-xl bg-slate-950 border border-slate-800 pl-8 pr-3 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-400"
                  />
                </div>

                {/* Quick-Add Bar */}
                {!readOnly && (
                  <form onSubmit={handleQuickAddTextItem} className="flex items-center gap-1.5">
                    <input
                      type="text"
                      maxLength={80}
                      value={quickAddName}
                      onChange={(e) => setQuickAddName(e.target.value)}
                      placeholder="Quick-add text card..."
                      className="w-40 sm:w-48 rounded-xl bg-slate-950 border border-slate-800 px-3 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-400"
                    />
                    <button
                      type="submit"
                      className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-white whitespace-nowrap"
                    >
                      Quick Add
                    </button>
                  </form>
                )}
              </div>
            </div>

            {/* Bench Drop Area */}
            <div
              ref={setBenchDropRef}
              onClick={() => {
                if (!readOnly && selectedItemId) {
                  moveSelectedToContainer('bench');
                }
              }}
              className={`min-h-[96px] rounded-xl border border-dashed p-3 flex flex-wrap items-start gap-2 transition-colors ${
                isBenchOver
                  ? 'border-amber-400 bg-amber-500/10'
                  : selectedItemId && !readOnly
                    ? 'border-amber-500/40 bg-slate-950/60 cursor-pointer'
                    : 'border-slate-800 bg-slate-950/50'
              }`}
            >
              <SortableContext items={filteredBenchIds} strategy={rectSortingStrategy}>
                {filteredBenchIds.map((itemId) => {
                  const item = state.items[itemId];
                  if (!item) return null;
                  return (
                    <ItemTile
                      key={item.id}
                      item={item}
                      config={state.boardConfig}
                      isSelected={selectedItemId === item.id}
                      readOnly={readOnly}
                      consensus={showConsensusBadges ? consensusData?.items[item.id] : undefined}
                      onSelectForMove={handleSelectItemForMove}
                      onEditItem={(i) => setEditingItem(i)}
                    />
                  );
                })}
              </SortableContext>

              {filteredBenchIds.length === 0 && (
                <div className="w-full py-6 text-center text-xs text-slate-500">
                  {benchIds.length > 0
                    ? 'No unranked items match your filter.'
                    : readOnly
                      ? 'All items have been ranked.'
                      : 'Bench is empty. Drop images here, paste (Ctrl+V), or click Add Item Box.'}
                </div>
              )}
            </div>
          </section>
        )}

        <DragOverlay>
          {activeDragItem ? (
            <div className="opacity-95 scale-105 pointer-events-none">
              <ItemTile item={activeDragItem} config={state.boardConfig} isSelected={false} readOnly />
            </div>
          ) : null}
        </DragOverlay>
      </DndContext>

      {/* Mobile & Quick Tap-to-Move Bar (only shown when an item is selected, compact single-row) */}
      {!readOnly && selectedItem && (
        <div className="fixed bottom-3 left-1/2 -translate-x-1/2 z-40 max-w-[95vw] bg-slate-900/95 backdrop-blur-md border border-amber-500/50 rounded-2xl px-3 py-2 shadow-2xl flex items-center gap-2 overflow-x-auto">
          <span className="text-xs font-semibold text-amber-300 truncate max-w-[110px] shrink-0">
            {selectedItem.name}
          </span>
          <div className="flex items-center gap-1 shrink-0">
            {state.tiers.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => moveSelectedToContainer(t.id)}
                style={{ backgroundColor: t.color }}
                className="min-w-[34px] h-8 px-2 rounded-lg text-xs font-bold text-slate-950 truncate max-w-[68px]"
                title={`Move to ${t.label}`}
              >
                {t.label.slice(0, 6)}
              </button>
            ))}
            <button
              type="button"
              onClick={() => moveSelectedToContainer('bench')}
              className="h-8 px-2.5 rounded-lg bg-slate-800 text-xs font-medium text-slate-200 whitespace-nowrap"
            >
              Bench
            </button>
            <button
              type="button"
              onClick={() => setEditingItem(selectedItem)}
              className="h-8 px-2.5 rounded-lg bg-slate-800 text-xs font-medium text-amber-300 whitespace-nowrap"
            >
              Edit
            </button>
            <button
              type="button"
              onClick={() => setSelectedItemId(null)}
              aria-label="Cancel selection"
              className="p-1.5 rounded-lg text-slate-400 hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Drawers & Modals */}
      <CustomizeDrawer
        open={customizeOpen}
        config={state.boardConfig}
        onClose={() => setCustomizeOpen(false)}
        onChange={(nextConfig) => setState((prev) => ({ ...prev, boardConfig: nextConfig }))}
        onAddTierRow={handleAddTierRow}
        onResetPlacements={() => {
          setState((prev) => {
            const allIds = Object.keys(prev.items);
            const nextPlacements: Record<string, string[]> = { bench: allIds };
            for (const t of prev.tiers) {
              nextPlacements[t.id] = [];
            }
            return { ...prev, placements: nextPlacements };
          });
          showToast('Moved all items back to the bench', 'info');
        }}
      />

      {(addItemOpen || editingItem) && (
        <AddEditItemModal
          editingItem={editingItem}
          onClose={() => {
            setAddItemOpen(false);
            setEditingItem(null);
          }}
          onAddItems={addItemsToBench}
          onUpdateItem={handleUpdateItem}
          onDuplicateItem={handleDuplicateItem}
          onDeleteItem={handleDeleteItem}
        />
      )}

      {editingTier && (
        <TierEditModal
          tier={editingTier}
          index={state.tiers.findIndex((t) => t.id === editingTier.id)}
          totalTiers={state.tiers.length}
          itemCountInTier={(state.placements[editingTier.id] ?? []).length}
          onClose={() => setEditingTier(null)}
          onSave={handleSaveTier}
          onDuplicate={handleDuplicateTier}
          onClear={handleClearTier}
          onDelete={handleDeleteTier}
          onMoveUp={(id) => handleMoveTier(id, -1)}
          onMoveDown={(id) => handleMoveTier(id, 1)}
        />
      )}

      <ShareExportModal
        open={shareModalOpen}
        state={state}
        templateId={templateMeta?.id ?? null}
        templateSlug={templateMeta?.slug ?? null}
        onClose={() => setShareModalOpen(false)}
        onSavedToCloud={(id) => setCloudShareId(id)}
      />

      <PublishTemplateModal
        open={publishModalOpen}
        isSignedIn={isSignedIn}
        state={state}
        editingTemplate={templateMeta}
        onSignIn={onSignIn}
        onClose={() => setPublishModalOpen(false)}
        onPublished={(tpl) => onTemplateUpdated?.(tpl)}
      />

      {consensusData && (
        <ConsensusModal
          open={consensusOpen}
          sampleSize={consensusData.sampleSize}
          consensusItems={consensusData.items}
          items={state.items}
          tiers={state.tiers}
          showOverlayOnBoard={showConsensusBadges}
          onToggleOverlay={setShowConsensusBadges}
          onClose={() => setConsensusOpen(false)}
        />
      )}
    </div>
  );
}
