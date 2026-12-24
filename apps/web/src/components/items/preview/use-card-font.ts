"use client";

import { useEffect, useState } from "react";

/** The game's font, which the card is set in (item-preview.css). */
const CARD_FONT = '16px "TF2 Secondary"';
/** The longest the card stays unseen while its item and font are read. */
const LONGEST_WAIT_MS = 1000;

const isLoaded = () =>
	typeof document === "undefined" ||
	!document.fonts ||
	document.fonts.check(CARD_FONT);

/**
 * Whether the card's font is here. It is wider than the site's own: a name
 * that wraps once it comes made the open card a line taller (#1621).
 */
function useCardFont(): boolean {
	const [ready, setReady] = useState(isLoaded);
	useEffect(() => {
		if (ready) {
			return;
		}
		const done = () => setReady(true);
		document.fonts.load(CARD_FONT).then(done, done);
	}, [ready]);
	return ready;
}

/**
 * Whether the card stays unseen for now: its item is still read (`filling`) or
 * its font is not here. After LONGEST_WAIT_MS it opens with what it has: a slow
 * catalog looked as if pointing at an item did nothing (#1621). The card stays
 * when the mouse goes on to another item, so each item has its own wait.
 */
export function useCardWait(
	filling: boolean,
	itemId: string | null | undefined
): boolean {
	const lettered = useCardFont();
	const key = itemId ?? "";
	const [waitedFor, setWaitedFor] = useState<string | null>(null);
	useEffect(() => {
		const timer = setTimeout(() => setWaitedFor(key), LONGEST_WAIT_MS);
		return () => clearTimeout(timer);
	}, [key]);
	return (filling || !lettered) && waitedFor !== key;
}
