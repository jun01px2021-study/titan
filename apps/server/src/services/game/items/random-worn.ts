// `items.loadout.worn` (#2285): what the random slots of a player's TF2 loadout
// gave them at their last spawn. The loadout page shows it on the slots
// (services/tf2/creations/random-now.ts). Only a note for the player: nothing
// is given or counted for it, and the last one per class stays.
import { weaponClassOf } from "@hype/contracts/weapon-loadout";
import { Tf2RandomWornModel } from "@hype/db";
import { itemsLoadoutWorn } from "@hype/game-contract";

import { registerEvent } from "../core/registry";
import { ownerOf } from "./common";

export function registerLoadoutWornEvent(): void {
	registerEvent(
		itemsLoadoutWorn,
		async (ctx, { classType, items, slug }, session) => {
			const { userId } = ownerOf(ctx);
			const tfClass = weaponClassOf(classType)?.id;
			if (!tfClass) {
				return { saved: false };
			}
			const now = items.map(({ australium, pick, place, slot }) => ({
				...(australium && { australium }),
				defindex: pick,
				...(place > 0 && { place }),
				slot,
			}));
			await Tf2RandomWornModel.updateOne(
				{ class: tfClass, userId },
				{ $set: { now, slug } },
				{ session, upsert: true }
			);
			return { saved: true };
		}
	);
}
