"use client";

// "Open", "Use" and "Equip" do it on the page you are on (#2030), not in the
// inventory. The button is often gone by then (a popover, a toast, a card that
// closes), so the wish is kept here and done once per page by ItemNowHost.
import { useSyncExternalStore } from "react";

/** What to do with an item the player has. */
export interface ItemWish {
	/** The very copy. Without it: one of `itemId` (own-copy.ts on the server). */
	copyId?: string;
	/** Chests: how many of its kind to open (1 when absent). */
	count?: number;
	itemId?: string;
	/** Runs once it was opened or used, or when its window closes. */
	onDone?: () => void;
	/** "now" opens or uses it, "window" shows it with all that it can do. */
	want: "now" | "window";
}

interface Wishes {
	/** The key of what is being opened or used now. */
	busy: string | null;
	/** Has anything been asked on this page? The host loads its code then. */
	used: boolean;
	/** Asked, and not started yet. */
	wish: ItemWish | null;
}

const NOTHING: Wishes = { busy: null, used: false, wish: null };
const listeners = new Set<() => void>();
let wishes = NOTHING;

function set(change: Partial<Wishes>) {
	wishes = { ...wishes, ...change };
	for (const listener of listeners) {
		listener();
	}
}

const subscribe = (listener: () => void) => {
	listeners.add(listener);
	return () => {
		listeners.delete(listener);
	};
};

export const wishKey = ({
	copyId,
	itemId,
}: Pick<ItemWish, "copyId" | "itemId">): string => copyId ?? itemId ?? "";

/** Does it here and now. One at a time: a press during another is ignored. */
export function itemNow(wish: ItemWish) {
	if (wishes.busy === null && wishes.wish === null) {
		set({ used: true, wish });
	}
}

/** Takes the wish once, so nothing is opened or used twice. */
export function takeWish(wish: ItemWish): boolean {
	if (wishes.wish !== wish) {
		return false;
	}
	set({ busy: wishKey(wish), wish: null });
	return true;
}

export const wishEnded = () => set({ busy: null });

export const useWishes = (): Wishes =>
	useSyncExternalStore(
		subscribe,
		() => wishes,
		() => NOTHING
	);

/** Is this copy or item being opened or used right now? */
export function useWishBusy(key: string): boolean {
	const { busy, wish } = useWishes();
	return busy === key || (wish !== null && wishKey(wish) === key);
}
