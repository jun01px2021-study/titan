// The one design a visitor without Titan+ works on: it stays on the device
// (#1783) and moves to their account when they have Titan+.
import { isKnownPiece } from "@hype/contracts/flair-catalog";
import { cleanLook } from "@hype/contracts/theme-look";

import { DESIGN_NAME_MAX } from "./design-model";
import type { DraftBody } from "./draft-keeper";

const KEY = "titan-theme-draft";

export interface LocalDraft extends DraftBody {
	/** The kept design it changes, for a member whose Titan+ ended. */
	id: string | null;
}

/** What was stored, or null when it is not a whole design. */
export function parseLocalDraft(text: string | null): LocalDraft | null {
	try {
		const raw = JSON.parse(text ?? "null") as Partial<LocalDraft> | null;
		const look = cleanLook(raw?.look, isKnownPiece);
		const name = typeof raw?.name === "string" ? raw.name.trim() : "";
		return look && name
			? {
					id: typeof raw?.id === "string" ? raw.id : null,
					look,
					name: name.slice(0, DESIGN_NAME_MAX),
				}
			: null;
	} catch {
		return null;
	}
}

export function readLocalDraft(): LocalDraft | null {
	try {
		return parseLocalDraft(window.localStorage.getItem(KEY));
	} catch {
		// A private window may have no storage.
		return null;
	}
}

/** Keeps the design on the device; false when there is no room for it. */
export function writeLocalDraft(draft: LocalDraft | null): boolean {
	try {
		if (draft) {
			window.localStorage.setItem(KEY, JSON.stringify(draft));
		} else {
			window.localStorage.removeItem(KEY);
		}
		return true;
	} catch {
		return false;
	}
}
