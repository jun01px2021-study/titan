// Save and Share of what a class wears (#2031). Picks live in a private
// working copy; Save turns that copy into a loadout of the player's list, or
// writes its items over the loadout it began with. Each reads the preset
// again first, so it saves what is worn by then. No React here.

import type { PresetLoadout } from "@hype/contracts/tf2-creations/active";
import type { Visibility } from "@hype/contracts/tf2-creations/index";
import type { WeaponClass } from "@hype/contracts/weapon-loadout";

import {
	createLoadout,
	presetLoadouts,
	updateLoadout,
	wearOnPreset,
} from "@/lib/tf2/loadouts";

import { wornOn } from "./wear-change";

interface Place {
	cls: WeaponClass;
	preset: number;
}

export interface SaveRequest extends Place {
	/** Another loadout next to the one the picks began with. */
	asNew: boolean;
	name: string;
	visibility: Visibility;
}

export interface ShareRequest extends Place {
	/** Used for picks that no loadout has yet. */
	name: string;
	/** Save the changes too; without it the link opens the loadout as saved. */
	save: boolean;
}

interface Kept {
	name: string;
	slug: string;
}

async function worn({ cls, preset }: Place): Promise<PresetLoadout> {
	const row = wornOn(await presetLoadouts(preset), cls.id);
	if (!row) {
		throw new Error(`The ${cls.name} wears nothing you picked here.`);
	}
	return row;
}

export async function saveWorn(request: SaveRequest): Promise<Kept> {
	const { asNew, cls, name, preset, visibility } = request;
	const { payload, saved, slug } = await worn(request);
	const details = { name, visibility };
	if (saved && !asNew) {
		return updateLoadout(saved.slug, {
			...details,
			...(saved.changed && { payload }),
		});
	}
	if (saved?.slug !== slug) {
		// The working copy itself joins the list.
		return updateLoadout(slug, details);
	}
	const made = await createLoadout({ ...details, payload });
	// The class goes on with the new one. Both have the same items, so the
	// save stands when this fails, and pressing it again would make a third.
	await wearOnPreset(preset, [
		{ class: cls.id, kept: [], slug: made.slug },
	]).catch(() => undefined);
	return made;
}

/** Makes sure the link opens for anyone, and says which one it is. */
export async function shareWorn(request: ShareRequest): Promise<Kept> {
	const { payload, saved, slug } = await worn(request);
	if (!saved) {
		return updateLoadout(slug, { name: request.name, visibility: "unlisted" });
	}
	const change = {
		...(request.save && saved.changed && { payload }),
		...(saved.visibility === "private" && { visibility: "unlisted" as const }),
	};
	return Object.keys(change).length > 0
		? updateLoadout(saved.slug, change)
		: { name: saved.name, slug: saved.slug };
}
