import { useCallback, useReducer } from 'react';
import type { TierBoardState } from '../types/tier.ts';

const MAX_HISTORY = 50;

interface HistoryState {
  past: TierBoardState[];
  present: TierBoardState;
  future: TierBoardState[];
}

type StateUpdater = TierBoardState | ((prev: TierBoardState) => TierBoardState);

type HistoryAction =
  | { type: 'SET'; updater: StateUpdater; recordHistory: boolean }
  | { type: 'RECORD_PAST_SNAPSHOT'; previous: TierBoardState }
  | { type: 'REPLACE_ALL'; next: TierBoardState }
  | { type: 'UNDO' }
  | { type: 'REDO' };

function reducer(state: HistoryState, action: HistoryAction): HistoryState {
  switch (action.type) {
    case 'SET': {
      const next =
        typeof action.updater === 'function' ? action.updater(state.present) : action.updater;
      if (next === state.present) return state;
      if (!action.recordHistory) {
        return { ...state, present: next };
      }
      const nextPast = [...state.past, state.present].slice(-MAX_HISTORY);
      return {
        past: nextPast,
        present: next,
        future: [],
      };
    }
    case 'RECORD_PAST_SNAPSHOT': {
      if (JSON.stringify(action.previous.placements) === JSON.stringify(state.present.placements)) {
        return state;
      }
      const nextPast = [...state.past, action.previous].slice(-MAX_HISTORY);
      return {
        ...state,
        past: nextPast,
        future: [],
      };
    }
    case 'REPLACE_ALL':
      return {
        past: [],
        present: action.next,
        future: [],
      };
    case 'UNDO': {
      if (state.past.length === 0) return state;
      const previous = state.past[state.past.length - 1];
      const newPast = state.past.slice(0, -1);
      return {
        past: newPast,
        present: previous,
        future: [state.present, ...state.future].slice(0, MAX_HISTORY),
      };
    }
    case 'REDO': {
      if (state.future.length === 0) return state;
      const next = state.future[0];
      const newFuture = state.future.slice(1);
      return {
        past: [...state.past, state.present].slice(-MAX_HISTORY),
        present: next,
        future: newFuture,
      };
    }
    default:
      return state;
  }
}

export function useBoardHistory(initialState: TierBoardState) {
  const [history, dispatch] = useReducer(reducer, {
    past: [],
    present: initialState,
    future: [],
  });

  const setState = useCallback((updater: StateUpdater, recordHistory = true) => {
    dispatch({ type: 'SET', updater, recordHistory });
  }, []);

  const recordPastSnapshot = useCallback((previous: TierBoardState) => {
    dispatch({ type: 'RECORD_PAST_SNAPSHOT', previous });
  }, []);

  const resetBoard = useCallback((next: TierBoardState) => {
    dispatch({ type: 'REPLACE_ALL', next });
  }, []);

  const undo = useCallback(() => dispatch({ type: 'UNDO' }), []);
  const redo = useCallback(() => dispatch({ type: 'REDO' }), []);

  return {
    state: history.present,
    canUndo: history.past.length > 0,
    canRedo: history.future.length > 0,
    undoCount: history.past.length,
    redoCount: history.future.length,
    setState,
    recordPastSnapshot,
    resetBoard,
    undo,
    redo,
  };
}
