"use client";

import { type RefObject, useEffect, useState } from "react";

/** Whether the element is on screen; drawn motion rests while it is not. */
export function useOnScreen(ref: RefObject<HTMLElement | null>): boolean {
	const [onScreen, setOnScreen] = useState(false);
	useEffect(() => {
		const node = ref.current;
		if (!node || typeof IntersectionObserver === "undefined") {
			setOnScreen(true);
			return;
		}
		const observer = new IntersectionObserver(([entry]) => {
			setOnScreen(Boolean(entry?.isIntersecting));
		});
		observer.observe(node);
		return () => observer.disconnect();
	}, [ref]);
	return onScreen;
}
