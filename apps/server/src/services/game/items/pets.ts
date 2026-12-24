// `items.pet.feed` and `items.pet.rename` (#1608): the !pet menu of the game
// (pets_tf2). The rules are the website's (../../inventory/pets/care.ts), and a
// refusal there goes back to the plugin with its code: PET_FULL, NOT_OWNED,
// ITEM_NOT_FOUND, INVALID_NAME, NAME_NOT_ALLOWED.
import { itemsPetFeed, itemsPetRename } from "@hype/game-contract";

import { feedPet, renamePet } from "../../inventory/pets/care";
import { registerEvent } from "../core/registry";
import { ownerOf } from "./common";

export function registerPetEvents(): void {
	registerEvent(itemsPetFeed, async (ctx, { copy, food }, session) => {
		const owner = ownerOf(ctx);
		const { favourite, hunger, left, pet } = await feedPet(owner, copy, food, {
			session,
			via: "in-game",
		});
		ctx.budget("itemsDestroyed", 1);
		ctx.touch(owner.steamId, "inventory");
		// The rev watch leaves the food of a pet out (./index.ts).
		if (pet.equipped && hunger.before !== hunger.after) {
			ctx.touch(owner.steamId, "loadout");
		}
		ctx.audit({ food, inventoryId: copy });
		return {
			favourite,
			food: pet.food,
			hunger: hunger.after,
			left,
		};
	});

	registerEvent(itemsPetRename, async (ctx, { copy, name }, session) => {
		const owner = ownerOf(ctx);
		const pet = await renamePet(owner, copy, name, session);
		if (pet.equipped) {
			ctx.touch(owner.steamId, "loadout");
		}
		ctx.audit({ inventoryId: copy });
		return { name: pet.name };
	});
}
