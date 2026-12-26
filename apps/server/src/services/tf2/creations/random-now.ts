// What the random slots of a TF2 loadout gave the player last (#2285): the game
// server tells it after a spawn (services/game/items/random-worn.ts), and the
// loadout page shows it on the slot.

import type { RandomNow } from "@hype/contracts/tf2-creations/active";
import type { TfClass } from "@hype/contracts/tf2-creations/common";
import type { Loadout } from "@hype/contracts/tf2-creations/loadout";
import {
	type RandomSlotName,
	randomSlotKey,
} from "@hype/contracts/tf2-creations/random";
import { type mongoose, Tf2RandomWornModel } from "@hype/db";

type Id = string | mongoose.Types.ObjectId;

interface Worn {
	class: TfClass;
	payload: Loadout["Payload"];
	slug: string;
}

/** For a loadout with random slots: what they gave last, for the slots that
 * are random still. Undefined for one that gave nothing yet. */
export async function randomNow(
	userId: Id,
	loadouts: readonly Worn[]
): Promise<(loadout: Worn) => RandomNow[] | undefined> {
	const random = loadouts.filter(({ payload }) => payload.random?.length);
	if (random.length === 0) {
		return () => undefined;
	}
	const rows = await Tf2RandomWornModel.find(
		{ class: { $in: random.map((loadout) => loadout.class) }, userId },
		{ class: 1, now: 1, slug: 1 }
	).lean();
	return ({ class: tfClass, payload, slug }) => {
		const row = rows.find((one) => one.class === tfClass && one.slug === slug);
		const keys = new Set((payload.random ?? []).map(randomSlotKey));
		const now = (row?.now ?? []).flatMap(
			({ australium, defindex, place, slot }) => {
				const one: RandomNow = {
					...(australium && { australium }),
					defindex,
					...(place && { place }),
					slot: slot as RandomSlotName,
				};
				return keys.has(randomSlotKey(one)) ? [one] : [];
			}
		);
		return now.length > 0 ? now : undefined;
	};
}
