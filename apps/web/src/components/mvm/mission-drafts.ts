"use client";

// The Mission Maker's drafts (#919), kept in this browser like the HUD
// builder's layout: every change is saved at once, so a reload or a closed
// tab loses nothing. A draft saved to the titan.tf account, or opened from a
// share link, remembers which saved mission it is, so Save writes over the
// player's own and copies someone else's.

import type {
	MissionCreation,
	Visibility,
} from "@hype/contracts/tf2-creations/index";

import { type Mission, newId, newMission } from "@/lib/mvm/mission";

/** The saved mission a draft came from or was last saved as. */
export interface DraftRemote {
	owner: MissionCreation["Summary"]["owner"];
	/** When it was saved or opened: a draft edited later has unsaved changes. */
	savedAt: number;
	slug: string;
	visibility: Visibility;
}

export interface Draft {
	id: string;
	mission: Mission;
	remote?: DraftRemote;
	updatedAt: number;
}

const KEY = "titan:mvm-mission-drafts";
const ACTIVE_KEY = "titan:mvm-mission-active";

/** Enough of a mission's shape to trust a stored draft. */
function isDraft(value: unknown): value is Draft {
	if (!value || typeof value !== "object") {
		return false;
	}
	const draft = value as Partial<Draft>;
	const mission = draft.mission as Partial<Mission> | undefined;
	return (
		typeof draft.id === "string" &&
		typeof draft.updatedAt === "number" &&
		mission?.schema === 1 &&
		typeof mission.name === "string" &&
		Array.isArray(mission.waves) &&
		Array.isArray(mission.missions)
	);
}

function isRemote(value: unknown): value is DraftRemote {
	const remote = value as Partial<DraftRemote> | undefined;
	return (
		typeof remote?.slug === "string" &&
		typeof remote.savedAt === "number" &&
		typeof remote.visibility === "string" &&
		typeof remote.owner?.id === "string"
	);
}

/** A stored link that no longer reads is dropped; the draft stays. */
const withValidRemote = (draft: Draft): Draft => {
	if (draft.remote === undefined || isRemote(draft.remote)) {
		return draft;
	}
	const { remote: _gone, ...rest } = draft;
	return rest;
};

/** The stored drafts, newest first. */
export function loadDrafts(): Draft[] {
	try {
		const parsed: unknown = JSON.parse(
			window.localStorage.getItem(KEY) ?? "[]"
		);
		return Array.isArray(parsed)
			? parsed
					.filter(isDraft)
					.map(withValidRemote)
					.sort((a, b) => b.updatedAt - a.updatedAt)
			: [];
	} catch {
		return [];
	}
}

/** Saves every draft; false when the browser keeps nothing (private window, full storage). */
export function saveDrafts(drafts: readonly Draft[]): boolean {
	try {
		window.localStorage.setItem(KEY, JSON.stringify(drafts));
		return true;
	} catch {
		return false;
	}
}

export function loadActiveId(): string | null {
	try {
		return window.localStorage.getItem(ACTIVE_KEY);
	} catch {
		return null;
	}
}

export function saveActiveId(id: string): void {
	try {
		window.localStorage.setItem(ACTIVE_KEY, id);
	} catch {
		// Nothing kept: the newest draft opens next time.
	}
}

export const newDraft = (
	mission: Mission = newMission(),
	remote?: DraftRemote
): Draft => ({
	id: newId(),
	mission,
	...(remote ? { remote } : {}),
	updatedAt: Date.now(),
});

/** Changed since it was last saved to (or opened from) the account. */
export const hasUnsavedChanges = (draft: Draft): boolean =>
	draft.remote !== undefined && draft.updatedAt > draft.remote.savedAt;
