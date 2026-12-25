// Starts something heavy (a 3D figure) only once the page can be used: after
// its pictures and code are in and the browser has a quiet moment. A figure
// that starts earlier takes the line and the processor from the page itself.

/** The part of `window` this needs; a test gives its own. */
export interface UsablePage {
	addEventListener: (
		type: "load",
		listener: () => void,
		options: { once: boolean }
	) => void;
	cancelIdleCallback?: (id: number) => void;
	clearTimeout: (id: number) => void;
	document: { readyState: string };
	removeEventListener: (type: "load", listener: () => void) => void;
	requestIdleCallback?: (
		start: () => void,
		options: { timeout: number }
	) => number;
	setTimeout: (start: () => void, ms: number) => number;
}

/** A page that never ends loading (one picture hangs) is not waited for. */
const LONGEST_LOAD_MS = 10_000;
/** Nor is a quiet moment that does not come. */
const LONGEST_BUSY_MS = 2500;
/** Safari has no requestIdleCallback. */
const PAUSE_MS = 200;

/** Runs `start` once the page is usable; the answer calls it off. */
export function whenUsable(
	start: () => void,
	page: UsablePage = window
): () => void {
	let idle: number | undefined;
	let timer: number | undefined;
	const calm = () => {
		page.removeEventListener("load", calm);
		page.clearTimeout(timer ?? 0);
		if (page.requestIdleCallback) {
			idle = page.requestIdleCallback(start, { timeout: LONGEST_BUSY_MS });
		} else {
			timer = page.setTimeout(start, PAUSE_MS);
		}
	};
	if (page.document.readyState === "complete") {
		calm();
	} else {
		page.addEventListener("load", calm, { once: true });
		timer = page.setTimeout(calm, LONGEST_LOAD_MS);
	}
	return () => {
		page.removeEventListener("load", calm);
		page.clearTimeout(timer ?? 0);
		if (idle !== undefined) {
			page.cancelIdleCallback?.(idle);
		}
	};
}
