/** The nearest box that scrolls the element, or null for the window. */
export function scrollArea(element: HTMLElement): HTMLElement | null {
	for (let box = element.parentElement; box; box = box.parentElement) {
		const { overflowY } = getComputedStyle(box);
		if (
			(overflowY === "auto" || overflowY === "scroll") &&
			box.scrollHeight > box.clientHeight
		) {
			return box;
		}
	}
	return null;
}

/** The parts of an IntersectionObserverEntry that `nearsEnd` reads. */
export interface SentinelEntry {
	boundingClientRect: { top: number };
	isIntersecting: boolean;
}

/**
 * The reader is coming up to the end of a list: its sentinel is within the
 * preload margin and still at or below the top of the visible area
 * (`viewTop`, the top of the scroll area, 0 for the window). A reader who
 * has already scrolled past the list, into the footer, gets no new page on
 * their own: scroll anchoring would keep them in the footer while the list
 * grew above them, so it would load page after page. The "More" link under
 * the list stays for them.
 */
export function nearsEnd(entry: SentinelEntry, viewTop = 0): boolean {
	return entry.isIntersecting && entry.boundingClientRect.top >= viewTop;
}

/** The top edge of the visible area of `root`, the window when null. */
function viewTopOf(root: HTMLElement | null): number {
	return root ? root.getBoundingClientRect().top : 0;
}

/**
 * Calls `onNear` as the reader comes within `rootMargin` of `node`, the end of
 * a list, inside the box that scrolls it (the window when none does). Returns
 * the way to stop. It looks for that box in the next frame, when the browser
 * works out the page's styles anyway: asked right after a list was drawn, it
 * had to do that work one more time (#1459).
 */
export function watchEnd(
	node: HTMLElement,
	rootMargin: string,
	onNear: () => void
): () => void {
	if (typeof IntersectionObserver === "undefined") {
		return () => undefined;
	}
	let observer: IntersectionObserver | null = null;
	const frame = requestAnimationFrame(() => {
		const root = scrollArea(node);
		observer = new IntersectionObserver(
			(entries) => {
				const top = viewTopOf(root);
				if (entries.some((entry) => nearsEnd(entry, top))) {
					onNear();
				}
			},
			{ root, rootMargin }
		);
		observer.observe(node);
	});
	return () => {
		cancelAnimationFrame(frame);
		observer?.disconnect();
	};
}
