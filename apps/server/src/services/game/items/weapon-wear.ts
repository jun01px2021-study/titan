// `items.weapon.wear` (#1599): the plugin saves how worn a kept robot or giant
// weapon is, one report per copy at wave end, drop, death, class change and
// leaving. Reports come late, twice or in any order, so the copy's durability
// only ever goes down and everything else changes nothing.
//
// A copy breaks only by a report that says so: `broken` with durability 0, for
// a robot's or giant's weapon this player owns. Durability 0 alone is stored
// as 1. A broken weapon is never deleted: it stays in the inventory as Broken
// for good (../../inventory/broken.ts), marked once, with one history entry
// (`broken`, via `worn-out`), and leaves the loadout (#1349).
//
// A kit makes the number go up again (#1658) and counts it in
// `weapon.repairs`. A report says which count it is about; one from before the
// last repair is about wear that is gone, so it changes nothing.
//
// Saving wear does not touch the player's sections: neither the inventory nor
// the loadout section carries it (./index.ts, `ignoreFields`).
import { mostDurability } from "@hype/contracts/weapon-kits";
import { WEAPON_DURABILITY } from "@hype/contracts/weapon-wear";
import { InventoryItemModel } from "@hype/db";
import { itemsWeaponWear } from "@hype/game-contract";

import {
	breakCopy,
	repairedTimes,
	wearDownCopy,
} from "../../inventory/item-gateway-wear";
import { dropWeaponPicks } from "../../inventory/loadout-weapons";
import {
	ITEM_WRAPPED,
	isWrapped,
	NOT_WRAPPED,
	wrappedMessage,
} from "../../inventory/wrapped";
import { type EventCtx, registerEvent } from "../core/registry";
import type { ClientSession, ObjectId } from "../core/types";
import { ownerOf } from "./common";

/** Sources whose weapons wear; a Legend's is not one of them. */
const WEARING_SOURCES = Object.keys(WEAPON_DURABILITY);

/** The answer for a copy that is not there, or is broken already. */
const NOTHING_LEFT = { broken: false, durability: 0 };

/** The weapon breaks, once: it stays in the inventory and leaves the loadout. */
async function breakWeapon(
	ctx: EventCtx,
	copy: { _id: ObjectId; wrap?: unknown },
	repairs: number,
	session: ClientSession
) {
	if (isWrapped(copy)) {
		return ctx.reject(ITEM_WRAPPED, wrappedMessage("worn out"));
	}
	const owner = ownerOf(ctx);
	const broke = await breakCopy(
		copy._id,
		owner.userId,
		{ id: ctx.gameEventId, type: "GameEvent" },
		session,
		{
			"weapon.source": { $in: WEARING_SOURCES },
			...repairedTimes(repairs),
			...NOT_WRAPPED,
		}
	);
	if (!broke) {
		return NOTHING_LEFT;
	}
	await dropWeaponPicks(owner.userId, copy._id, session);
	// Same brake as a removal: a server that breaks weapons in bulk is stopped.
	ctx.budget("itemsDestroyed", 1);
	ctx.touch(owner.steamId, "inventory", "loadout");
	ctx.audit({ inventoryId: String(copy._id), wornOut: true });
	return { broken: true, durability: 0 };
}

export function registerWeaponWearEvent(): void {
	registerEvent(itemsWeaponWear, async (ctx, payload, session) => {
		const owner = ownerOf(ctx);
		const { broken, durability, inventoryId, repairs = 0 } = payload;
		const copy = await InventoryItemModel.findById(
			inventoryId,
			{ userId: 1, weapon: 1, wrap: 1 },
			{ session }
		).lean();
		if (!copy) {
			return NOTHING_LEFT;
		}
		if (String(copy.userId) !== String(owner.userId)) {
			return ctx.reject("NOT_OWNED", "This weapon belongs to another player");
		}
		const fresh = WEAPON_DURABILITY[copy.weapon?.source ?? ""];
		if (!(copy.weapon && fresh)) {
			return ctx.reject("NOT_WEARABLE", "This item never wears");
		}

		const max = copy.weapon.maxDurability ?? fresh;
		// Over full for a reinforced weapon (#1844).
		const current = Math.min(
			copy.weapon.durability ?? max,
			mostDurability(max)
		);
		if (repairs !== (copy.weapon.repairs ?? 0)) {
			return { broken: false, durability: current };
		}
		if (broken && durability === 0) {
			return breakWeapon(ctx, copy, repairs, session);
		}

		const next = Math.max(durability, 1);
		if (next >= current) {
			return { broken: false, durability: current };
		}
		// Conditional in the database too, so a report never raises the number.
		const worn = await wearDownCopy(
			{ _id: copy._id, repairs },
			owner.userId,
			next,
			session
		);
		return { broken: false, durability: worn ? next : current };
	});
}
