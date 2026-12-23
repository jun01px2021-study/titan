"use client";

import { useEffect } from "react";

import { anchorOf, reveal } from "@/lib/reveal-anchor";

/**
 * A console link to one setting, opened from outside the console (#1126):
 * the browser looks for the setting before the page has loaded it and stays
 * at the top, so the jump is made once it is there.
 */
export function HashReveal() {
	useEffect(() => {
		const anchor = anchorOf(window.location.hash);
		return anchor ? reveal({ anchor: decodeURIComponent(anchor) }) : undefined;
	}, []);
	return null;
}
