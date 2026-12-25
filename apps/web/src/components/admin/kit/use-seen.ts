"use client";

import { type RefObject, useState } from "react";

import { useOnScreen } from "@/hooks/use-on-screen";

/**
 * Whether the element that `ref` is on has been on screen: what a card of a
 * long list loads then stays loaded when it scrolls out again.
 */
export function useSeen<T extends Element>(): {
	ref: RefObject<T | null>;
	seen: boolean;
} {
	const [seen, setSeen] = useState(false);
	const { onScreen, ref } = useOnScreen<T>(!seen);
	if (onScreen && !seen) {
		setSeen(true);
	}
	return { ref, seen };
}
