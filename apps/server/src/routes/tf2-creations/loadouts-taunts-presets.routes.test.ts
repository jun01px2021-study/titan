// The eight taunts of a TF2 loadout (#2014) in the changes of whole presets
// (#2024): a copy, a duplicate, Clear, Delete and their Undo take all eight
// along, TF2 and Titan taunts alike; a class pick and a shuffle leave them.

import { beforeEach, describe, expect, test } from "bun:test";
import {
	type LoadoutPresetView,
	loadoutLayer,
	type PresetUndo,
} from "@hype/contracts/loadout-presets";
import { titanTauntDefindex } from "@hype/contracts/taunts";
import type { PresetLoadouts } from "@hype/contracts/tf2-creations/active";
import type { Loadout } from "@hype/contracts/tf2-creations/loadout";

import {
	call,
	callPresets,
	clearCreations,
	db,
	makeUser,
	ok,
	registerCreationsSuite,
	type SessionUser,
	STOCK_SCOUT_PAYLOAD,
} from "./testing/kit";

type Items = Loadout["Payload"]["items"];

const SCOUT = 1;
const SOLDIER = 3;
const TITAN = ["floss", "moonwalk", "ninjarun"] as const;
const CHAT_DYE_SLOT = 5;

const taunt = (defindex: number, place: number): Items[number] => ({
	defindex,
	slot: "taunt",
	...(place > 1 ? { place } : {}),
});

/** Five of TF2 and the three Titan taunts of the Scout, one in each slot. */
const EIGHT: Items = [
	167,
	titanTauntDefindex(TITAN[0]) ?? -1,
	438,
	titanTauntDefindex(TITAN[1]) ?? -1,
	463,
	1015,
	1118,
	titanTauntDefindex(TITAN[2]) ?? -1,
].map((defindex, at) => taunt(defindex, at + 1));

registerCreationsSuite();
beforeEach(async () => {
	await clearCreations();
	await Promise.all([
		db.InventoryItemModel.deleteMany({}),
		db.LoadoutPresetsModel.deleteMany({}),
		db.LoadoutSlotModel.deleteMany({}),
		db.LoadoutUndoModel.deleteMany({}),
		db.StoreItemModel.deleteMany({}),
	]);
});

let made = 0;
async function give(user: SessionUser, type: string, name: string) {
	made += 1;
	const item = await db.StoreItemModel.create({
		function: name,
		legacyId: 7800 + made,
		name: `${type}: ${name}`,
		price: 0,
		quality: "Epic",
		type,
	});
	return db.InventoryItemModel.create({
		itemId: item._id,
		steamId: user.steamId,
		userId: user.id,
	});
}

const undo = (user: SessionUser, { undoId }: PresetUndo) =>
	callPresets(user, "POST", "/presets/undo", { undoId });

const taunts = async (user: SessionUser, preset: number, cls = "scout") =>
	(
		await ok<PresetLoadouts>(
			await call("GET", `/active/presets/${preset}`, user)
		)
	).loadouts.find((row) => row.class === cls)?.payload.items;

const wear = async (user: SessionUser, preset: number, items: Items) =>
	ok(
		await call("PUT", `/active/presets/${preset}`, user, {
			body: { ...STOCK_SCOUT_PAYLOAD, items },
		})
	);

/** A player whose Scout has all eight in preset A. */
async function dancer() {
	const user = await makeUser();
	const [floss] = await Promise.all(
		TITAN.map((slug) => give(user, "Taunt", slug))
	);
	await wear(user, 0, EIGHT);
	expect(await taunts(user, 0)).toEqual(EIGHT);
	return { floss, user };
}

describe("eight taunts in a change of whole presets", () => {
	test("a duplicate has all eight, and is changed on its own", async () => {
		const { user } = await dancer();
		const { id } = await callPresets<LoadoutPresetView>(
			user,
			"POST",
			"/presets/0/duplicate"
		);
		expect(await taunts(user, id)).toEqual(EIGHT);
		await wear(user, id, EIGHT.slice(0, 1));
		expect(await taunts(user, id)).toEqual(EIGHT.slice(0, 1));
		expect(await taunts(user, 0)).toEqual(EIGHT);
	});

	test("a copy replaces them, and Undo brings the old ones back", async () => {
		const { user } = await dancer();
		const old = [taunt(1118, 5), taunt(438, 8)];
		await wear(user, 1, old);
		const done = await callPresets<PresetUndo>(user, "POST", "/presets/copy", {
			from: 0,
			to: [1, 2],
		});
		expect(await taunts(user, 1)).toEqual(EIGHT);
		expect(await taunts(user, 2)).toEqual(EIGHT);
		await undo(user, done);
		expect(await taunts(user, 1)).toEqual(old);
		expect(await taunts(user, 2)).toBeUndefined();
		expect(await taunts(user, 0)).toEqual(EIGHT);
	});

	test("Clear and Delete take all eight, and Undo brings them back", async () => {
		const { user } = await dancer();
		for (const path of ["/0", "/presets/0"]) {
			// biome-ignore-start lint/performance/noAwaitInLoops: one change after the other
			const done = await callPresets<PresetUndo>(user, "DELETE", path);
			expect(await db.Tf2ActiveLoadoutModel.countDocuments({})).toBe(0);
			await undo(user, done);
			expect(await taunts(user, 0)).toEqual(EIGHT);
			// biome-ignore-end lint/performance/noAwaitInLoops: one change after the other
		}
	});

	test("a Titan taunt sold before Undo stays gone, the others keep their slots", async () => {
		const { floss, user } = await dancer();
		const done = await callPresets<PresetUndo>(user, "DELETE", "/0");
		await db.InventoryItemModel.deleteOne({ _id: floss?._id });
		await undo(user, done);
		expect(await taunts(user, 0)).toEqual(
			EIGHT.filter(({ place }) => place !== 2)
		);
	});

	test("the picks of one class and a shuffle leave them alone", async () => {
		const { user } = await dancer();
		const dye = await give(user, "Chat Dye", "ff0000");
		const scout = loadoutLayer(0, SCOUT);
		await callPresets(user, "PUT", `/${scout}/${CHAT_DYE_SLOT}`, {
			inventoryId: String(dye._id),
		});
		await callPresets(user, "POST", "/presets/copy", {
			from: scout,
			to: [loadoutLayer(0, SOLDIER)],
		});
		expect(await taunts(user, 0, "soldier")).toBeUndefined();
		await callPresets(user, "DELETE", `/${scout}`);
		await callPresets(user, "POST", "/presets/0/shuffle", { from: "owned" });
		expect(await taunts(user, 0)).toEqual(EIGHT);
	});
});
