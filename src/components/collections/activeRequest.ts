// Which saved request the active tab shows, so the sidebar can mark it and
// reveal it (expand its collection and folders, scroll it into view) when
// you switch tabs — Emre's report, 2026-12-09.

import { useEffect, useRef } from 'react';
import { useRequestStore } from '@/stores/requestStore';
import { useCollectionStore } from '@/stores/collectionStore';
import { useCollectionTreeUIStore } from '@/stores/collectionTreeUIStore';
import type { Collection } from '@/types';

type RequestState = ReturnType<typeof useRequestStore.getState>;

function activeRequestId(s: RequestState): string | undefined {
  return s.tabs.find((t) => t.id === s.activeTabId)?.requestId;
}

/** The saved request id shown in the active tab, if any. */
export function useActiveRequestId(): string | undefined {
  return useRequestStore(activeRequestId);
}

/** Ids of the collection and folders that hold the request, outermost first. */
export function ancestorsOf(collections: Collection[], requestId: string): string[] | null {
  for (const c of collections) {
    if ((c.requests ?? []).some((r) => r.id === requestId)) return [c.id];
    const inner = ancestorsOf(c.children ?? [], requestId);
    if (inner) return [c.id, ...inner];
  }
  return null;
}

// The request to scroll to once its row renders. Set on a tab switch,
// before React renders, so the row's effect finds it whether it was
// already on screen or appears because its folder just opened.
let pending: string | null = null;
// The active request whose folders were last opened: each one is revealed
// once, so a refetch or a keystroke never reopens a folder you closed.
let revealed: string | undefined;
let seen: string | undefined;

function reveal() {
  const id = activeRequestId(useRequestStore.getState());
  if (!id || id === revealed) return;
  const { collections, publicCollections } = useCollectionStore.getState();
  const own = ancestorsOf(collections ?? [], id);
  const shared = ancestorsOf(publicCollections ?? [], id);
  // Not loaded yet (after a reload): try again when the collections arrive.
  if (!own && !shared) return;
  revealed = id;
  pending = id;
  useCollectionTreeUIStore.getState().expandAncestors([
    ...(own ?? []),
    ...(shared ?? []).map(publicNodeKey),
  ]);
}

useRequestStore.subscribe((s) => {
  const id = activeRequestId(s);
  if (id === seen) return;
  seen = id;
  revealed = undefined;
  reveal();
});

useCollectionStore.subscribe((s, prev) => {
  if (s.collections !== prev.collections || s.publicCollections !== prev.publicCollections) reveal();
});

/** Expansion key of a node in the Public section, apart from the same
 *  collection's node under Private. */
export function publicNodeKey(collectionId: string): string {
  return `pub:${collectionId}`;
}

/** True once for the row that should scroll into view. */
export function takeReveal(requestId: string): boolean {
  if (pending !== requestId) return false;
  pending = null;
  return true;
}

/** For a sidebar request row: whether it is the active tab's request, and a
 *  ref that scrolls the row into view when a tab switch reveals it. */
export function useActiveRow<T extends HTMLElement>(requestId: string) {
  const active = useActiveRequestId() === requestId;
  const ref = useRef<T | null>(null);
  useEffect(() => {
    if (active && takeReveal(requestId)) ref.current?.scrollIntoView({ block: 'nearest' });
  }, [active, requestId]);
  return { active, ref };
}
