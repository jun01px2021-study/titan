// Saves the cart's amounts (#1823). Pressing "+" 200 times used to send 200
// requests and ran into the server's limit; now the presses only move the
// number on the page, and the last one is saved once they stop.
import { type Clock, PAGE_CLOCK } from "@/lib/amount";

import type { CartChange } from "./cart-change";

/** The presses have stopped for this long: save the number. */
const SETTLED_MS = 500;
/** After this many saves they are spaced out, to stay under the limit. */
const QUICK_SAVES = 20;
const SPACED_MS = 2000;

export interface CartSaverView {
	/** Amounts picked on the page that the server has not confirmed yet. */
	drafts: ReadonlyMap<string, number>;
	/** The server asked to wait: the amounts are kept and saved after it. */
	waiting: boolean;
}

export interface CartSaver {
	change: (change: CartChange) => void;
	/** Save everything now (the page closes). */
	flush: () => void;
	subscribe: (listener: () => void) => () => void;
	view: () => CartSaverView;
}

export function createCartSaver({
	clock = PAGE_CLOCK,
	failed,
	now = Date.now,
	retryAfter,
	save,
}: {
	clock?: Clock;
	/** A final refusal: the draft is gone, show the server's cart again. */
	failed: (error: unknown) => void;
	now?: () => number;
	/** How long to wait when `error` only asks to slow down, else null. */
	retryAfter: (error: unknown) => number | null;
	save: (change: CartChange) => Promise<void>;
}): CartSaver {
	const listeners = new Set<() => void>();
	const saving = new Set<string>();
	let shown: CartSaverView = { drafts: new Map(), waiting: false };
	let notBefore = 0;
	let saves = 0;
	let timer: unknown;

	const show = (next: Partial<CartSaverView>) => {
		shown = { ...shown, ...next };
		for (const listener of listeners) {
			listener();
		}
	};
	const drop = (itemId: string) => {
		const drafts = new Map(shown.drafts);
		drafts.delete(itemId);
		show({ drafts });
	};

	const schedule = (ms: number) => {
		clock.clear(timer);
		timer = clock.later(
			() => {
				// One at a time: the save under way starts the next one.
				const [next] = shown.drafts;
				if (next && saving.size === 0) {
					send(next[0], next[1]);
				}
			},
			Math.max(ms, notBefore - now())
		);
	};

	const send = async (itemId: string, quantity: number) => {
		saving.add(itemId);
		saves += 1;
		notBefore = saves > QUICK_SAVES ? now() + SPACED_MS : 0;
		try {
			await save({ itemId, quantity });
			show({ waiting: false });
			// Pressed again meanwhile: that newer number is still to be saved.
			if (shown.drafts.get(itemId) === quantity) {
				drop(itemId);
			}
		} catch (error) {
			const wait = retryAfter(error);
			if (wait === null) {
				drop(itemId);
				show({ waiting: false });
				failed(error);
			} else {
				notBefore = now() + wait;
				show({ waiting: true });
			}
		} finally {
			saving.delete(itemId);
			if (shown.drafts.size > 0) {
				schedule(SETTLED_MS);
			}
		}
	};

	return {
		change: ({ itemId, quantity }) => {
			show({ drafts: new Map(shown.drafts).set(itemId, quantity) });
			schedule(quantity === 0 ? 0 : SETTLED_MS);
		},
		flush: () => {
			clock.clear(timer);
			for (const [itemId, quantity] of shown.drafts) {
				if (!saving.has(itemId)) {
					send(itemId, quantity);
				}
			}
		},
		subscribe: (listener) => {
			listeners.add(listener);
			return () => listeners.delete(listener);
		},
		view: () => shown,
	};
}
