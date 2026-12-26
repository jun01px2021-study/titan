// A loadout preset that shuffles by itself (#2024): on every spawn, round or
// map its unlocked slots roll again, into the same rolls a "Random Item" slot
// has (./rolls). The picks the player saved stay as they are and show again
// when the shuffle is turned off, or in a slot nothing fits.
import {
	PRESET_ID_MAX,
	type PresetMoment,
	type ShufflePool,
} from "@hype/contracts/loadout-presets";

import {
	type PresetEntry,
	type PresetList,
	readPresets,
} from "../../inventory/presets/list";
import { SHUFFLE_SLOTS } from "../../inventory/presets/shuffle";
import type { ClientSession, ObjectId } from "../core/types";
import { slotKeyOfId } from "./common";

export interface AutoShuffle {
	from: ShufflePool;
	/** The slots it rolls. */
	keys: ReadonlySet<string>;
	when: PresetMoment;
}

export function autoShuffleOf(
	preset: PresetEntry | undefined
): AutoShuffle | null {
	if (!preset?.shuffle) {
		return null;
	}
	const locked = new Set(preset.locks);
	const keys = SHUFFLE_SLOTS.flatMap(({ slot }) => {
		const key = locked.has(slot) ? null : slotKeyOfId(slot);
		return key ? [key] : [];
	});
	return { ...preset.shuffle, keys: new Set(keys) };
}

export const entryOf = (
	list: PresetList,
	preset: number
): PresetEntry | undefined => list.presets.find(({ id }) => id === preset);

/** The shuffle of a preset; a class layer has none of its own. */
export const readAutoShuffle = async (
	userId: ObjectId,
	layer: number,
	session: ClientSession
): Promise<AutoShuffle | null> =>
	layer > PRESET_ID_MAX
		? null
		: autoShuffleOf(entryOf(await readPresets(userId, session), layer));
