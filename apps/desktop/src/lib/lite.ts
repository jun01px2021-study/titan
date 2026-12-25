// "Low performance mode" (pages/settings.tsx), as on titan.tf (Settings,
// Customization): effects, blur and animations go, and lists ask less often.
// Kept in this window's storage, like the theme: it is about the PC. The mark
// is the website's own, `<html data-lite>`, so the website's parts in the
// launcher follow it too (@hype/site/lib/a11y). `public/theme-init.js` sets it
// before the first paint.
import { LITE_ATTRIBUTE } from "@hype/site/lib/a11y";
import { watchSpeed } from "@hype/site/lib/watch-speed";
import { deviceJudged } from "@hype/site/lib/when-judged";
import { useSyncExternalStore } from "react";
import { toast } from "sonner";

export type LiteMode = "auto" | "off" | "on";

const STORAGE_KEY = "low-performance";
/** What "auto" found on this PC: "auto-on" once it was slow. */
const FOUND_SLOW = "auto-on";
const TOAST_MS = 12_000;

export interface Lite {
	mode: LiteMode;
	on: boolean;
}

/** The saved text as a choice; nothing saved is Auto on a quick PC. */
export function liteOf(saved: string | null): Lite {
	if (saved === "on" || saved === "off") {
		return { mode: saved, on: saved === "on" };
	}
	return { mode: "auto", on: saved === FOUND_SLOW };
}

function readSaved(): Lite {
	try {
		return liteOf(localStorage.getItem(STORAGE_KEY));
	} catch {
		return liteOf(null);
	}
}

let current = readSaved();
let stopWatching: (() => void) | undefined;
const subscribers = new Set<() => void>();

function save(text: string | null) {
	current = liteOf(text);
	try {
		if (text === null) {
			localStorage.removeItem(STORAGE_KEY);
		} else {
			localStorage.setItem(STORAGE_KEY, text);
		}
	} catch {
		// Not saved (storage unavailable); still applied.
	}
	apply();
	for (const notify of subscribers) {
		notify();
	}
}

/** "Auto" looks at the PC until it is slow; a test's browser is left alone. */
function apply() {
	document.documentElement.toggleAttribute(LITE_ATTRIBUTE, current.on);
	stopWatching?.();
	stopWatching = undefined;
	if (current.mode === "auto" && !current.on && !navigator.webdriver) {
		stopWatching = watchSpeed(() => {
			save(FOUND_SLOW);
			toast("Low performance mode is on, because this PC looks slow.", {
				action: { label: "Undo", onClick: () => save("off") },
				description: "You can change it in Settings.",
				duration: TOAST_MS,
				id: "lite-auto",
			});
		});
	} else {
		deviceJudged();
	}
}

/** Before the first render, so nothing moves for a moment. */
export const startLite = apply;

/** A player's pick; "auto" looks at the PC again. */
export const setLite = (mode: LiteMode) => save(mode === "auto" ? null : mode);

function subscribe(notify: () => void) {
	subscribers.add(notify);
	return () => {
		subscribers.delete(notify);
	};
}

export const useLiteMode = (): Lite =>
	useSyncExternalStore(subscribe, () => current);
