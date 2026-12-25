"use client";

import { useState, useSyncExternalStore } from "react";

import { isLite, subscribeLite } from "@/lib/a11y";

const unknown = () => null;

/**
 * Low performance mode, live. Null in the server render and the first client
 * render, when nobody knows yet: heavy things wait for `false`.
 */
export function useLite(): boolean | null {
	return useSyncExternalStore<boolean | null>(subscribeLite, isLite, unknown);
}

/**
 * The gate every 3D view goes through. While `hold`, draw the still picture
 * and load nothing; while `offer`, show the "Show in 3D" button
 * (components/site/show-in-3d.tsx), whose press is `show`. `already` is for a
 * view that was asked for before it opened (the item viewer).
 */
export function useStill3d(already = false) {
	const lite = useLite();
	const [asked, setAsked] = useState(already);
	return {
		hold: lite !== false && !asked,
		offer: lite === true && !asked,
		show: () => setAsked(true),
	};
}
