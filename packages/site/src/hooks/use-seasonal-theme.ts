"use client";

import { useSyncExternalStore } from "react";

import { useLook } from "@/hooks/use-look";
import { prefersReducedMotion, subscribeReducedMotion } from "@/lib/a11y";
import { isSeason, type Season, SNOW_STORAGE_KEY } from "@/lib/seasonal-theme";

/* The season: `data-season` on <html> is the source of truth. */

function subscribeSeason(listener: () => void) {
	const observer = new MutationObserver(listener);
	observer.observe(document.documentElement, {
		attributeFilter: ["data-season"],
		attributes: true,
	});
	return () => observer.disconnect();
}

const readSeason = () => document.documentElement.dataset.season ?? "";
// Seasonal pieces render after hydration, so the server HTML stays the same
// for every visitor whatever the date.
const serverSeason = () => "";

/** The season on <html>, or null. */
export function useSeason(): Season | null {
	const value = useSyncExternalStore(subscribeSeason, readSeason, serverSeason);
	return isSeason(value) ? value : null;
}

/* The snow switch: a copy per browser in localStorage. A signed-in player's
   choice is on the account too (apps/web/src/lib/site-choices.ts, #668). */

const snowListeners = new Set<() => void>();

function subscribeSnow(listener: () => void) {
	snowListeners.add(listener);
	const onStorage = (event: StorageEvent) => {
		if (event.key === SNOW_STORAGE_KEY) {
			listener();
		}
	};
	window.addEventListener("storage", onStorage);
	return () => {
		snowListeners.delete(listener);
		window.removeEventListener("storage", onStorage);
	};
}

/** What this browser was told: on, off, or null when nobody chose. */
export function readSnowChoice(): boolean | null {
	try {
		const saved = localStorage.getItem(SNOW_STORAGE_KEY);
		return saved === "on" || saved === "off" ? saved === "on" : null;
	} catch {
		return null;
	}
}

const readSnow = () => readSnowChoice() ?? true;

/** Keeps the choice in this browser; null forgets it. */
export function setSnowEnabled(enabled: boolean | null) {
	try {
		if (enabled === null) {
			localStorage.removeItem(SNOW_STORAGE_KEY);
		} else {
			localStorage.setItem(SNOW_STORAGE_KEY, enabled ? "on" : "off");
		}
	} catch {
		// Storage blocked: snow stays as it was.
	}
	for (const listener of snowListeners) {
		listener();
	}
}

/** The viewer's snow switch (on unless they turned it off). */
export function useSnowSetting(): [boolean, (enabled: boolean) => void] {
	const enabled = useSyncExternalStore(subscribeSnow, readSnow, () => true);
	return [enabled, setSnowEnabled];
}

/** Reduced motion or low performance mode, live; true until known. */
export function usePrefersReducedMotion(): boolean {
	return useSyncExternalStore(
		subscribeReducedMotion,
		prefersReducedMotion,
		() => true
	);
}

/**
 * Decorations (snow caps, lights) show while a season is on and the
 * quiet look is off.
 */
export function useSeasonDecor(): Season | null {
	const season = useSeason();
	const { look } = useLook();
	return look.quiet ? null : season;
}

/** Snow falls when a snowy season is on, the viewer wants it and nothing says no. */
export function useSnowFalling(): boolean {
	const season = useSeasonDecor();
	const [enabled] = useSnowSetting();
	const reducedMotion = usePrefersReducedMotion();
	return season === "christmas" && enabled && !reducedMotion;
}
