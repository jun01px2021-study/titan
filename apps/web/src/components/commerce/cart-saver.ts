// Saves the cart's amounts (#1823). Pressing "+" 200 times used to send 200
// requests and ran into the server's limit; now the presses only move the
// number on the page, and the last one is saved once they stop. Every line
// that waits goes in one request, so 40 lines taken out are not 40 saves (#2123).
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
	save: (changes: readonly CartChange[]) => Promise<void>;
}): CartSaver {
	const listeners = new Set<() => void>();
	const saving = new Set<readonly CartChange[]>();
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
	const drop = (changes: readonly CartChange[]) => {
		const drafts = new Map(shown.drafts);
		for (const { itemId } of changes) {
			drafts.delete(itemId);
		}
		show({ drafts });
	};
	/** Every number that is not saved and not on its way. */
	const open = (): CartChange[] => {
		const sent = [...saving].flat();
		return [...shown.drafts]
			.map(([itemId, quantity]) => ({ itemId, quantity }))
			.filter(
				(draft) =>
					!sent.some(
						({ itemId, quantity }) =>
							itemId === draft.itemId && quantity === draft.quantity
					)
			);
	};

	const schedule = (ms: number) => {
		clock.clear(timer);
		timer = clock.later(
			() => {
				// One at a time: the save under way starts the next one.
				if (saving.size === 0) {
					send(open());
				}
			},
			Math.max(ms, notBefore - now())
		);
	};

	const send = async (changes: readonly CartChange[]) => {
		if (changes.length === 0) {
			return;
		}
		saving.add(changes);
		saves += 1;
		notBefore = saves > QUICK_SAVES ? now() + SPACED_MS : 0;
		try {
			await save(changes);
			show({ waiting: false });
			// Pressed again meanwhile: that newer number is still to be saved.
			drop(
				changes.filter(
					({ itemId, quantity }) => shown.drafts.get(itemId) === quantity
				)
			);
		} catch (error) {
			const wait = retryAfter(error);
			if (wait === null) {
				drop(changes);
				show({ waiting: false });
				failed(error);
			} else {
				notBefore = now() + wait;
				show({ waiting: true });
			}
		} finally {
			saving.delete(changes);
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
			send(open());
		},
		subscribe: (listener) => {
			listeners.add(listener);
			return () => listeners.delete(listener);
		},
		view: () => shown,
	};
}
