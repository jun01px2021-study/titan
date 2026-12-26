/// <reference types="bun" />

/**
 * A large backpack is not read whole for the few copies with a mark (#1459):
 * each read of them has a small index (@hype/db models/inventory-indexes.ts).
 */
import { expect, test } from "bun:test";
import { PET_SPECIES } from "@hype/contracts/pets/species";
import { InventoryItemModel, mongoose } from "@hype/db";

import { explainFind, profiledReads, readsOn } from "../../testing/plan-checks";
import {
	currentOwner,
	makeItem,
	setupInventoryDatabase,
} from "./inventory.fixtures";
import { ownedWearables } from "./loadout-owned";
import { repairedWeapons } from "./loadout-weapons";
import { livePets } from "./pets/worn";

setupInventoryDatabase();

const PLAIN = 400;
/** Copies with a mark, one of each kind. */
const MARKED = 8;
const [SPECIES] = PET_SPECIES.keys();

/** One owner with many plain copies of a trail, and one copy of every mark. */
async function fillBackpack() {
	const { steamId, userId } = currentOwner();
	const trail = await makeItem({ type: "Trail" });
	const at = new Date();
	const row = (more: Record<string, unknown> = {}) => ({
		_id: new mongoose.Types.ObjectId(),
		createdAt: at,
		favourite: false,
		itemId: trail._id,
		quantity: 1,
		steamId,
		updatedAt: at,
		userId,
		...more,
	});
	const oldest = row({ wrap: { at, by: userId } });
	const plain = Array.from({ length: PLAIN }, () => row());
	const unusual = row({ unusual: 13 });
	// Straight in: the marks are what the reads look for, not whole items.
	await InventoryItemModel.collection.insertMany([
		oldest,
		...plain,
		row({ paint: { at, key: "custom", spec: "FF0000" } }),
		row({ titleSize: { at, percent: 120 } }),
		row({ styles: ["level"] }),
		unusual,
		row({ pet: { species: SPECIES, xp: 0 } }),
		row({ weapon: { classType: 1 } }),
		row({ weapon: { classType: 1, repairs: 1 } }),
	]);
	return { trail, unusual, userId };
}

const docsRead = async (fn: () => Promise<unknown>): Promise<number[]> =>
	readsOn(await profiledReads(fn), "store_inventory").map(
		(op) => op.docsExamined ?? 0
	);

test("the Equip buttons read the marked copies only, and pick the Unusual one", async () => {
	const { trail, unusual, userId } = await fillBackpack();
	const docs = await docsRead(() => ownedWearables(userId));
	expect(docs.length).toBeGreaterThanOrEqual(3);
	expect(Math.max(...docs)).toBeLessThanOrEqual(MARKED);

	const owned = await ownedWearables(userId);
	expect(owned.map((one) => [one.itemId, one.id])).toEqual([
		[String(trail._id), String(unusual._id)],
	]);
});

test("so do the pets, the weapons, the repaired ones and the medals' styles", async () => {
	const { userId } = await fillBackpack();
	const filters = [
		livePets({ userId }),
		{ userId, "weapon.classType": { $exists: true }, wrap: null },
		{ styles: "level", "styles.0": { $exists: true }, userId, wrap: null },
	];
	for (const filter of filters) {
		// biome-ignore lint/performance/noAwaitInLoops: one plan after the other.
		const { docs, plan } = await explainFind(InventoryItemModel.find(filter));
		expect(plan).not.toContain("COLLSCAN");
		expect(docs).toBeGreaterThan(0);
		expect(docs).toBeLessThanOrEqual(MARKED);
	}
	const docs = await docsRead(() => repairedWeapons(userId));
	expect(docs).toEqual([1]);
});
