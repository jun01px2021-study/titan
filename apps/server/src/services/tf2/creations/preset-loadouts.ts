// The loadout page's side of the worn loadouts (#1726): every item of a
// preset, and a pick there, which is saved and worn at once. It is the same
// saved loadout the TF2 builder edits, so there is no second store.

import { presetLetter } from "@hype/contracts/loadout-presets";
import type { PresetLoadout } from "@hype/contracts/tf2-creations/active";
import type { TfClass } from "@hype/contracts/tf2-creations/common";
import {
	type Loadout,
	loadoutContract,
} from "@hype/contracts/tf2-creations/loadout";
import { WEAPON_CLASSES } from "@hype/contracts/weapon-loadout";
import { Tf2ActiveLoadoutModel, type Tf2CreationRecord } from "@hype/db";

import { wearLoadout, wornLoadouts } from "./active";
import type { CreationService } from "./service";

/** What the user wears on each class in a preset, with every item. */
export async function presetLoadouts(
	userId: string,
	preset: number
): Promise<PresetLoadout[]> {
	const worn = await wornLoadouts(userId, preset);
	return worn.flatMap(({ class: tfClass, record }) => {
		// Checked when it was saved; one the rules no longer allow is not given
		// in game either.
		const payload = loadoutContract.payload.safeParse(record.payload);
		return payload.success
			? [
					{
						class: tfClass,
						name: record.name,
						payload: payload.data as Loadout["Payload"],
						slug: record.slug,
					},
				]
			: [];
	});
}

/** "Scout A": the loadout a first pick in preset A makes. */
function presetName(tfClass: TfClass, preset: number): string {
	const name = WEAPON_CLASSES.find(({ id }) => id === tfClass)?.name;
	return `${name ?? tfClass} ${presetLetter(preset)}`;
}

/**
 * A pick changes the loadout itself only when nobody else sees it and no other
 * preset wears it. A shared one stays as it was shared.
 */
async function isOnlyHere(record: Tf2CreationRecord): Promise<boolean> {
	return (
		record.visibility === "private" &&
		(await Tf2ActiveLoadoutModel.countDocuments({
			creationId: record._id,
		})) === 1
	);
}

/** Saves the items of one class in a preset and wears them. */
export async function savePresetLoadout(
	service: CreationService,
	userId: string,
	preset: number,
	payload: Loadout["Payload"]
): Promise<void> {
	const worn = (await wornLoadouts(userId, preset)).find(
		(one) => one.class === payload.class
	);
	if (worn && (await isOnlyHere(worn.record))) {
		await service.update(worn.record, { payload }, userId);
		return;
	}
	if (!worn && payload.items.length === 0) {
		return;
	}
	const { slug } = await service.create(userId, {
		name: presetName(payload.class, preset),
		payload,
		visibility: "private",
	});
	await wearLoadout(await service.loadOwned(slug, userId), preset);
}
