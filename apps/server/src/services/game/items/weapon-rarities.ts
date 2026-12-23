// Rarity by stats for the weapons kept before #1656: they have no roll, so
// they are Base weapons, and their rarity was the one of their source (every
// giant's Epic, every robot's Uncommon). Run once by
// scripts/backfill-weapon-rarity.ts; safe to run again.
import { BankItemModel, InventoryItemModel, StoreItemModel } from "@hype/db";
import { KEPT_WEAPON_ITEM_TYPE } from "@hype/game-contract";

import { invalidateItemCaches } from "../../inventory/staff-items/audit";
import { weaponRarity } from "../../inventory/weapon-rarity";
import type { ObjectId } from "../core/types";
import { keptWeaponKey } from "./weapons";

interface StoredCopy {
	_id: ObjectId;
	serial?: number | null;
	weapon: Parameters<typeof keptWeaponKey>[0];
}

export interface RatedDefinition {
	copies: number;
	/** Why nothing was changed, or null. */
	left: string | null;
	name: string;
	now: string;
	was: string;
}

/** The definitions of every kept weapon, with the copies' rarity by their stats. Changes them only with `write`. */
export async function rateKeptWeapons(
	write: boolean
): Promise<RatedDefinition[]> {
	const defs = await StoreItemModel.find({
		type: KEPT_WEAPON_ITEM_TYPE,
		weaponKey: { $type: "string" },
	}).sort({ _id: 1 });
	const rated: RatedDefinition[] = [];
	for (const def of defs) {
		const filter = { itemId: def._id, "weapon.classType": { $exists: true } };
		const fields = { serial: 1, weapon: 1 };
		// biome-ignore lint/performance/noAwaitInLoops: one definition at a time keeps a live database quiet
		const [held, banked] = await Promise.all([
			InventoryItemModel.find(filter, fields).lean<StoredCopy[]>(),
			BankItemModel.find(filter, fields).lean<StoredCopy[]>(),
		]);
		const copies = [...held, ...banked];
		const keys = new Set(copies.map((copy) => keptWeaponKey(copy.weapon)));
		const [key] = keys;
		const [first] = copies;
		const was = def.quality ?? "";
		const row = { copies: copies.length, name: def.name, now: was, was };
		if (!(key && first)) {
			rated.push({ ...row, left: "no copies" });
			continue;
		}
		if (keys.size > 1) {
			rated.push({ ...row, left: "its copies have different rarities" });
			continue;
		}
		const now = weaponRarity(first.weapon);
		if (key !== def.weaponKey) {
			const other = await StoreItemModel.exists({
				weaponKey: { $eq: key, $type: "string" },
			});
			if (other) {
				rated.push({ ...row, left: "another definition has this rarity" });
				continue;
			}
		}
		rated.push({ ...row, left: null, now });
		if (!write) {
			continue;
		}
		// save() also writes the search name, which has the rarity in it.
		def.quality = now;
		def.weaponKey = key;
		await def.save();
		const unrated = { ...filter, "weapon.rarity": { $exists: false } };
		const rate = { $set: { "weapon.rarity": now } };
		await Promise.all([
			InventoryItemModel.updateMany(unrated, rate),
			BankItemModel.updateMany(unrated, rate),
		]);
	}
	if (write && rated.some((row) => row.left === null)) {
		invalidateItemCaches();
	}
	return rated;
}
