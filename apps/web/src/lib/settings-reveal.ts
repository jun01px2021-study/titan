/**
 * Asks the settings pages to scroll to a setting and light it up, from
 * anywhere on the site (the ⌘K command menu). The settings search
 * (components/core/settings-search.tsx) listens while a settings page is
 * open; otherwise the request waits for it to mount. React-free.
 */
import type { SettingsEntry } from "./settings-index";

export type RevealTarget = Pick<SettingsEntry, "anchor" | "card">;

/** A request nobody took this soon (the page never opened) is dropped. */
export const REVEAL_PENDING_MS = 10_000;

const listeners = new Set<(target: RevealTarget) => void>();
let pending: { at: number; target: RevealTarget } | null = null;

/** Reveal this setting: now if a settings page is open, else once one is. */
export function revealSetting(target: RevealTarget, now = Date.now()) {
	if (listeners.size === 0) {
		pending = { at: now, target };
		return;
	}
	pending = null;
	for (const listener of listeners) {
		listener(target);
	}
}

/** Called with every request made while it listens; returns the unsubscribe. */
export function onRevealSetting(listener: (target: RevealTarget) => void) {
	listeners.add(listener);
	return () => {
		listeners.delete(listener);
	};
}

/** The request made before the settings page opened, once. */
export function takeRevealSetting(now = Date.now()): RevealTarget | null {
	const request = pending;
	pending = null;
	return request && now - request.at < REVEAL_PENDING_MS
		? request.target
		: null;
}
