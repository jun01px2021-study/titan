"use client";

import { useEffect, useState } from "react";

/** What a player does with a pointer that is not just lying there. */
const AWAKE = ["pointermove", "pointerdown"] as const;

/**
 * True from the first HTML until the pointer first moves (titan#1459). A
 * pointer that happens to lie over the left edge while a page loads opened the
 * sidebar and pushed the whole page aside, with nobody having asked for it.
 * The sidebar opens on hover once the pointer moves (`data-rail-rest`,
 * src/rail.css). The saved width, "Keep sidebar open", keyboard focus and
 * touch are not held back.
 */
export function useRailRest(): boolean {
	const [rest, setRest] = useState(true);
	useEffect(() => {
		if (!rest) {
			return;
		}
		const wake = () => setRest(false);
		for (const type of AWAKE) {
			document.addEventListener(type, wake);
		}
		return () => {
			for (const type of AWAKE) {
				document.removeEventListener(type, wake);
			}
		};
	}, [rest]);
	return rest;
}
