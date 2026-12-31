import { useCallback, useEffect, useRef, useState } from 'react';
import { listDrafts, listMessages, MESSAGE_PAGE_SIZE, readDraft, type MailRow, type SavedDraft } from './api';
import type { Folder } from './mailbox';

const DRAFT_BATCH_SIZE = 4;
const CACHE_TTL = 30_000;

interface Page {
  rows: MailRow[];
  drafts: SavedDraft[];
  draftIds: string[];
  cursor?: number;
  updatedAt: number;
}

const empty: Page = { rows: [], drafts: [], draftIds: [], updatedAt: 0 };

export function useMailboxPages(folder: Folder, drafts: boolean, onError: (error: unknown) => void) {
  const key = drafts ? 'drafts' : folder;
  const cache = useRef(new Map<string, Page>());
  const active = useRef<AbortController | null>(null);
  const [state, setState] = useState({ key, page: empty, loading: true });
  const page = state.key === key ? state.page : empty;

  const load = useCallback(async (mode: 'cached' | 'refresh' | 'more' = 'refresh') => {
    active.current?.abort();
    const controller = new AbortController();
    active.current = controller;
    const { signal } = controller;
    const previous = cache.current.get(key) ?? empty;
    if (mode === 'cached' && Date.now() - previous.updatedAt < CACHE_TTL) {
      setState({ key, page: previous, loading: false });
      return;
    }
    setState({ key, page: previous, loading: true });
    try {
      let next: Page;
      if (key === 'drafts') {
        const draftIds = mode === 'more' ? previous.draftIds : await listDrafts(signal);
        const offset = mode === 'more' ? previous.drafts.length : 0;
        const batch = await Promise.all(draftIds.slice(offset, offset + DRAFT_BATCH_SIZE).map(id => readDraft(id, signal)));
        next = { ...empty, draftIds, drafts: mode === 'more' ? [...previous.drafts, ...batch] : batch, updatedAt: Date.now() };
      } else {
        const batch = await listMessages(key, mode === 'more' ? previous.cursor : undefined, signal);
        const unique = new Map((mode === 'more' ? previous.rows : []).map(row => [row.id, row]));
        batch.forEach(row => unique.set(row.id, row));
        const lastCursor = batch.at(-1)?.cursor;
        next = {
          ...empty,
          rows: [...unique.values()],
          cursor: batch.length === MESSAGE_PAGE_SIZE && (mode !== 'more' || lastCursor !== previous.cursor) ? lastCursor : undefined,
          updatedAt: Date.now(),
        };
      }
      if (signal.aborted) return;
      cache.current.set(key, next);
      setState({ key, page: next, loading: false });
    } catch (error) {
      if (signal.aborted) return;
      onError(error);
      setState({ key, page: previous, loading: false });
    }
  }, [key, onError]);

  useEffect(() => {
    void load('cached');
    return () => active.current?.abort();
  }, [load]);

  const markRead = (id: string, read: boolean) => {
    const current = cache.current.get(key);
    if (!current) return;
    const next = { ...current, rows: current.rows.map(row => row.id === id ? { ...row, read } : row) };
    cache.current.set(key, next);
    setState(value => value.key === key ? { ...value, page: next } : value);
  };

  const invalidateDrafts = useCallback(() => { cache.current.delete('drafts'); }, []);
  const invalidateFolder = (target: Folder) => { if (target !== key) cache.current.delete(target); };
  return {
    rows: page.rows,
    drafts: page.drafts,
    draftTotal: page.draftIds.length,
    loading: state.key !== key || state.loading,
    hasMore: key === 'drafts' ? page.draftIds.length > page.drafts.length : page.cursor !== undefined,
    load,
    markRead,
    invalidateDrafts,
    invalidateFolder,
  };
}
