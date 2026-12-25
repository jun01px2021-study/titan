// The eight taunt slots of a loadout (#2014): TF2 taunts and the player's own
// Titan taunts beside each other, and a Titan taunt only for as long as they
// have a copy of it.

import { beforeEach, describe, expect, test } from "bun:test";
import { titanTauntDefindex } from "@hype/contracts/taunts";
import type { PresetLoadouts } from "@hype/contracts/tf2-creations/active";
import type { Loadout } from "@hype/contracts/tf2-creations/loadout";

import {
	call,
	clearCreations,
	type Detail,
	db,
	expectError,
	loadoutInput,
	makeUser,
	ok,
	registerCreationsSuite,
	type SessionUser,
	STOCK_SCOUT_PAYLOAD,
	saveLoadout,
} from "./testing/kit";

type Payload = Loadout["Payload"];
type Items = Payload["items"];

registerCreationsSuite();
beforeEach(async () => {
	await clearCreations();
	await Promise.all([
		db.InventoryItemModel.deleteMany({}),
		db.StoreItemModel.deleteMany({}),
	]);
});

const number = (slug: string) => titanTauntDefindex(slug) ?? -1;
const FLOSS = number("floss");
const MOONWALK = number("moonwalk");

const withItems = (items: Items): Payload => ({
	...STOCK_SCOUT_PAYLOAD,
	items,
});

/** A high five in slot 1, Floss in slot 3 and Moonwalk in slot 8. */
const MIXED = withItems([
	{ defindex: 167, slot: "taunt", unusual: 3001 },
	{ defindex: FLOSS, place: 3, slot: "taunt" },
	{ defindex: MOONWALK, place: 8, slot: "taunt" },
]);

let made = 0;
/** One copy of a Titan taunt for the player; "wrapped" is still a present. */
async function give(user: SessionUser, slug: string, wrapped = false) {
	made += 1;
	const item = await db.StoreItemModel.create({
		function: slug,
		legacyId: 7700 + made,
		name: `Taunt: ${slug}`,
		price: 0,
		quality: "Epic",
		type: "Taunt",
	});
	return db.InventoryItemModel.create({
		itemId: item._id,
		steamId: user.steamId,
		userId: user.id,
		...(wrapped ? { wrap: { at: new Date(), by: user.id } } : {}),
	});
}

const inPreset = async (user: SessionUser) =>
	(await ok<PresetLoadouts>(await call("GET", "/active/presets/0", user)))
		.loadouts[0]?.payload.items;

describe("the taunt slots of a saved loadout", () => {
	test("TF2 and own Titan taunts come back in their slots", async () => {
		const ann = await makeUser();
		await Promise.all([give(ann, "floss"), give(ann, "moonwalk")]);
		const saved = await saveLoadout(ann, { payload: MIXED });
		const read = await ok<Detail>(await call("GET", `/${saved.slug}`));
		expect(read.payload).toEqual(MIXED);
	});

	test("a Titan taunt the player has no copy of is left out, the rest is saved", async () => {
		const ann = await makeUser();
		await Promise.all([give(ann, "floss"), give(ann, "moonwalk", true)]);
		const saved = await saveLoadout(ann, { payload: MIXED });
		const [highFive, floss] = MIXED.items as [Items[number], Items[number]];
		expect(saved.payload.items).toEqual([highFive, floss]);
		const edited = await ok<Detail>(
			await call("PATCH", `/${saved.slug}`, ann, {
				body: {
					payload: withItems([{ defindex: MOONWALK, slot: "taunt" }]),
				},
			})
		);
		expect(edited.payload.items).toEqual([]);
	});

	test("a copied loadout keeps only the Titan taunts its new owner has", async () => {
		const [ann, bob] = [await makeUser(), await makeUser()];
		await Promise.all([
			give(ann, "floss"),
			give(ann, "moonwalk"),
			give(bob, "moonwalk"),
		]);
		const saved = await saveLoadout(ann, { payload: MIXED });
		const copy = await ok<Detail>(
			await call("POST", `/${saved.slug}/fork`, bob, { body: {} }),
			201
		);
		expect(copy.payload.items.map((item) => item.defindex)).toEqual([
			167,
			MOONWALK,
		]);
	});

	test("one that was sold is out of the worn loadout, the others keep their slots", async () => {
		const ann = await makeUser();
		const [floss] = await Promise.all([
			give(ann, "floss"),
			give(ann, "moonwalk"),
		]);
		await ok(await call("PUT", "/active/presets/0", ann, { body: MIXED }));
		expect(await inPreset(ann)).toEqual(MIXED.items);
		await db.InventoryItemModel.deleteOne({ _id: floss._id });
		expect(await inPreset(ann)).toEqual([
			{ defindex: 167, slot: "taunt", unusual: 3001 },
			{ defindex: MOONWALK, place: 8, slot: "taunt" },
		]);
	});

	test("another class's taunt and a slot twice are refused", async () => {
		const ann = await makeUser();
		const post = (items: Items) =>
			call("POST", "", ann, {
				body: loadoutInput({ payload: withItems(items) }),
			});
		await expectError(
			await post([{ defindex: number("burpees"), slot: "taunt" }]),
			400,
			"LOADOUT_ITEMS_INVALID"
		);
		await expectError(
			await post([
				{ defindex: 167, place: 2, slot: "taunt" },
				{ defindex: FLOSS, place: 2, slot: "taunt" },
			]),
			400,
			"VALIDATION_ERROR"
		);
	});
});
