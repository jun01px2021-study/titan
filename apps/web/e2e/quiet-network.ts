// Waits until a page has stopped loading. Playwright's "networkidle" never comes
// on this site: every signed-in tab keeps one live stream open (`GET /api/live`),
// so that wait always ran to its limit, on every page (#1424).
import type { Page, Request } from "@playwright/test";

/** Nothing on the way for this long counts as quiet. */
const QUIET_MS = 500;
/** Longer while no stream has opened: the page's own code may not run yet. */
const QUIET_WITHOUT_STREAM_MS = 2000;
const POLL_MS = 50;

type SeenRequest = Pick<Request, "isNavigationRequest" | "resourceType"> & {
	frame: () => { parentFrame: () => unknown };
};

/** The page itself goes to another address, not a frame inside it. */
function opensNewDocument(request: SeenRequest): boolean {
	if (!request.isNavigationRequest()) {
		return false;
	}
	try {
		return !request.frame().parentFrame();
	} catch {
		// Playwright has no frame yet for the first address of a popup.
		return true;
	}
}

/** Counts the requests of one page that are on the way, streams left out. */
export class NetworkWatch {
	readonly #now: () => number;
	readonly #open = new Set<SeenRequest>();
	#lastChange: number;
	#quietMs = QUIET_WITHOUT_STREAM_MS;

	constructor(now: () => number = Date.now) {
		this.#now = now;
		this.#lastChange = now();
	}

	started(request: SeenRequest) {
		if (request.resourceType() === "eventsource") {
			this.#quietMs = QUIET_MS;
			this.#lastChange = this.#now();
			return;
		}
		if (opensNewDocument(request)) {
			// A new document: what the old one still waited for is gone.
			this.#open.clear();
			this.#quietMs = QUIET_WITHOUT_STREAM_MS;
		}
		this.#open.add(request);
		this.#lastChange = this.#now();
	}

	ended(request: SeenRequest) {
		if (this.#open.delete(request)) {
			this.#lastChange = this.#now();
		}
	}

	/** Counts from now, so a click just before still gets time to load. */
	restart() {
		this.#lastChange = this.#now();
	}

	quiet(): boolean {
		const still = this.#now() - this.#lastChange;
		return this.#open.size === 0 && still >= this.#quietMs;
	}
}

const watches = new WeakMap<Page, NetworkWatch>();

/** Starts counting; call it before the page opens anything. Safe to repeat. */
export function watchNetwork(page: Page) {
	if (watches.has(page)) {
		return;
	}
	const watch = new NetworkWatch();
	watches.set(page, watch);
	page.on("request", (request) => watch.started(request));
	page.on("requestfinished", (request) => watch.ended(request));
	page.on("requestfailed", (request) => watch.ended(request));
}

/** Resolves when the page is quiet, or after `timeout` ms at the latest. */
export async function quietNetwork(page: Page, timeout: number) {
	const watch = watches.get(page);
	if (!watch) {
		throw new Error("quietNetwork: call watchNetwork(page) before page.goto");
	}
	watch.restart();
	const end = Date.now() + timeout;
	while (!watch.quiet() && Date.now() < end) {
		await page.waitForTimeout(POLL_MS);
	}
}
