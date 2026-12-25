// The item viewer (#2037) and the Inspect buttons that open it meet here, as
// the badge window's do (badge-window-store.ts): a button carries none of the
// viewer's code, and the viewer is mounted once (ItemInspectHost).
import type { PreviewItem } from "../preview/preview-data";

type Listener = (item: PreviewItem) => void;
const listeners = new Set<Listener>();
let preload: (() => void) | null = null;

/** Opens the item large, to turn and zoom. */
export function openItemInspect(item: PreviewItem): void {
	for (const listener of listeners) {
		listener(item);
	}
}

/** Starts the viewer's download (a button was pointed at or focused). */
export function preloadItemInspect(): void {
	preload?.();
}

/** The mounted viewer listens here; the returned function stops it. */
export function onItemInspectOpen(
	listener: Listener,
	load: () => void
): () => void {
	listeners.add(listener);
	preload = load;
	return () => {
		listeners.delete(listener);
		if (listeners.size === 0) {
			preload = null;
		}
	};
}
