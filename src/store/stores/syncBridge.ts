import { WorkspaceState } from '../../types/workspace';

interface SyncBridgeHandler {
  getSnapshot: () => WorkspaceState | null;
  onAfterMutation: (prevSnapshot: WorkspaceState | null, recordHistory: boolean) => void;
}

let handler: SyncBridgeHandler | null = null;

export function registerWorkspaceSyncBridge(h: SyncBridgeHandler): void {
  handler = h;
}

export function getWorkspaceSnapshotFromBridge(): WorkspaceState | null {
  return handler ? handler.getSnapshot() : null;
}

/**
 * Executes a store mutation and notifies the sync/persistence layer.
 * Captures `prevSnapshot` ONLY when `recordHistory` is true (structural actions),
 * avoiding snapshot overhead during continuous rich-text editing.
 */
export function commitWorkspaceMutation(
  mutate: () => boolean | void,
  options: { recordHistory?: boolean } = {}
): void {
  const recordHistory = options.recordHistory ?? true;
  const prevSnapshot = recordHistory && handler ? handler.getSnapshot() : null;
  const changed = mutate();
  if (changed === false) return;
  handler?.onAfterMutation(prevSnapshot, recordHistory);
}
