// The "Show other players' flair" setting (pages/settings.tsx), as on titan.tf
// (Settings, Customization): off, hats, frames and streak fire of others are
// not drawn, your own stay. It follows the player's account (account-flair.ts),
// with a copy in this window's storage, like the theme. The rule that hides them
// is the website's own (`othersOffRule`), drawn by
// components/others-flair-style.tsx.
import { useSyncExternalStore } from "react";

const STORAGE_KEY = "others-flair";
/** Turned off in this launcher; the account does not know yet. */
const OFF_HERE = "off";
/** Turned off on the account. */
const OFF_ACCOUNT = "off:account";

const stored = () => localStorage.getItem(STORAGE_KEY);

function readShown(): boolean {
	try {
		return ![OFF_HERE, OFF_ACCOUNT].includes(stored() ?? "");
	} catch {
		return true;
	}
}

let shown = readShown();
const subscribers = new Set<() => void>();

function apply() {
	if (shown) {
		document.documentElement.removeAttribute("data-flair-others");
	} else {
		document.documentElement.setAttribute("data-flair-others", "off");
	}
}

/** Before the first render, so nothing shows for a moment. */
export const startOthersFlair = apply;

function keep(next: boolean, off: string) {
	shown = next;
	try {
		if (next) {
			localStorage.removeItem(STORAGE_KEY);
		} else {
			localStorage.setItem(STORAGE_KEY, off);
		}
	} catch {
		// Not saved (storage unavailable); still applied.
	}
	apply();
	for (const fn of subscribers) {
		fn();
	}
}

/** The player's pick in this launcher. */
export const setOthersFlair = (next: boolean) => keep(next, OFF_HERE);

/** What the player's account says. */
export const followOthersFlair = (next: boolean) => keep(next, OFF_ACCOUNT);

/** Turned off here, while the account may not know. */
export function flairPickedHere(): boolean {
	try {
		return stored() === OFF_HERE;
	} catch {
		return false;
	}
}

function subscribe(fn: () => void) {
	subscribers.add(fn);
	return () => {
		subscribers.delete(fn);
	};
}

export const useOthersFlair = () =>
	useSyncExternalStore(subscribe, () => shown);
