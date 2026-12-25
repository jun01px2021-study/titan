import { useEffect } from "react";

/**
 * Marks the page while a viewer is open (`data-viewer-open` on <html>), so
 * that a window opened from it, such as the report of a picture (#2062), lies
 * over it: see the end of media-viewer.css.
 */
export function useViewerOpen(open: boolean): void {
	useEffect(() => {
		if (!open) {
			return;
		}
		const root = document.documentElement;
		root.setAttribute("data-viewer-open", "");
		return () => root.removeAttribute("data-viewer-open");
	}, [open]);
}
