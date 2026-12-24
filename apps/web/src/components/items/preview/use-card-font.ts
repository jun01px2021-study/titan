"use client";

import { useEffect, useState } from "react";

/** The game's font, which the card is set in (item-preview.css). */
const CARD_FONT = '16px "TF2 Secondary"';
/** On a slow line the card opens in the site's font after this long. */
const LONGEST_WAIT_MS = 1000;

const isLoaded = () =>
	typeof document === "undefined" ||
	!document.fonts ||
	document.fonts.check(CARD_FONT);

/**
 * Whether the card's font is here. It is wider than the site's own: a name
 * that wraps once it comes made the open card a line taller (#1621).
 */
export function useCardFont(): boolean {
	const [ready, setReady] = useState(isLoaded);
	useEffect(() => {
		if (ready) {
			return;
		}
		const done = () => setReady(true);
		const timer = setTimeout(done, LONGEST_WAIT_MS);
		document.fonts.load(CARD_FONT).then(done, done);
		return () => clearTimeout(timer);
	}, [ready]);
	return ready;
}
