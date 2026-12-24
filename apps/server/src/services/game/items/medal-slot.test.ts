// The Medal loadout slot (#204): a level medal is worn on the character. Other
// medals do not fit it, it is never random, and the game reads the medal's
// `function` from the loadout section (titan-cosmetics/medal.sp).
import { beforeAll, beforeEach, expect, test } from "bun:test";

import { medalItemFunction } from "@hype/contracts/medal-items";
import {
	WORN_MEDAL_SLOT_ID,
	WORN_MEDAL_SLOT_KEY,
} from "@hype/contracts/worn-medals";
import { InventoryItemModel, ProfileModel, StoreItemModel } from "@hype/db";
import { LOADOUT_SLOTS, LoadoutSectionSchema } from "@hype/game-contract";

import type { App } from "../../../app";
import {
	equipItem,
	LOADOUT_SLOT_BY_ID,
	loadoutOptions,
	randomizeSlot,
	slotsForItem,
} from "../../inventory";
import { clearGameDb, setupGameTests } from "../testing/setup";
import { createSimServer, type SimServer } from "../testing/sim";

const PLAYER = "76561198000004321";

let app: App;

beforeAll(async () => {
	app = await setupGameTests(["LoadoutSlot"]);
}, 120_000);

beforeEach(async () => {
	await clearGameDb();
});

/** The connected player as an inventory owner. */
async function join(sim: SimServer) {
	sim.connect(PLAYER);
	await sim.flush();
	const profile = await ProfileModel.findOne({ steamId: PLAYER }).lean();
	if (!profile?.userId) {
		throw new Error("the player has no account");
	}
	return { steamId: PLAYER, userId: profile.userId };
}

/** One copy of the medal `id`, owned by `owner`. */
async function medal(
	owner: Awaited<ReturnType<typeof join>>,
	id: string,
	legacyId: number
) {
	const item = await StoreItemModel.create({
		function: medalItemFunction(id),
		legacyId,
		name: `Medal ${id}`,
		price: 0,
		quality: "Rare",
		type: "Medal",
	});
	const row = await InventoryItemModel.create({ itemId: item._id, ...owner });
	return { inventoryId: String(row._id), itemId: String(item._id) };
}

test("the site and the game have the same Medal slot", () => {
	const spec = LOADOUT_SLOTS[WORN_MEDAL_SLOT_KEY];
	expect(spec?.id).toBe(WORN_MEDAL_SLOT_ID);
	expect(LOADOUT_SLOT_BY_ID.get(WORN_MEDAL_SLOT_ID)).toMatchObject({
		category: spec?.category,
		label: spec?.label,
	});
});

test("only level medals fit the slot", async () => {
	const fits = (fn: string) =>
		slotsForItem({ function: fn, type: "Medal" }).map((s) => s.slot);
	expect(fits("medal:career-5-8")).toEqual([WORN_MEDAL_SLOT_ID]);
	expect(fits("medal:prestige-0-1")).toEqual([WORN_MEDAL_SLOT_ID]);
	expect(fits("medal:other")).toEqual([]);

	const owner = await join(await createSimServer(app));
	const level = await medal(owner, "career-0-1", 6001);
	const other = await medal(owner, "other", 6002);
	const options = await loadoutOptions(owner.userId, "Medal");
	expect(options.map((o) => o.itemId)).toEqual([level.itemId]);
	await expect(
		equipItem(owner, other.inventoryId, 0, WORN_MEDAL_SLOT_ID)
	).rejects.toMatchObject({ code: "WRONG_SLOT" });
});

test("equipped in game without a slot it goes into the Medal slot, and the game gets its tier", async () => {
	const sim = await createSimServer(app);
	const owner = await join(sim);
	const { inventoryId } = await medal(owner, "prestige-2-3", 6003);
	const event = sim.emit("items.equip", PLAYER, { inventoryId });
	const { results } = await sim.flush();
	expect(results.get(sim.eventId(event.seq))).toMatchObject({
		result: { slot: WORN_MEDAL_SLOT_KEY },
		status: "applied",
	});
	const snap = await sim.snapshot(PLAYER, { sections: ["loadout"] });
	const sections = snap.body?.sections as Record<string, unknown>;
	const { slots } = LoadoutSectionSchema.parse(sections.loadout);
	expect(slots[WORN_MEDAL_SLOT_KEY]).toMatchObject({
		function: "medal:prestige-2-3",
	});
});

test("a medal is never random", async () => {
	const sim = await createSimServer(app);
	const owner = await join(sim);
	await expect(
		randomizeSlot(owner, 0, WORN_MEDAL_SLOT_ID)
	).rejects.toMatchObject({ code: "NOT_RANDOM" });
	const event = sim.emit("items.equip", PLAYER, {
		random: true,
		slot: WORN_MEDAL_SLOT_KEY,
	});
	const { results } = await sim.flush();
	expect(results.get(sim.eventId(event.seq))).toMatchObject({
		code: "INVALID_SLOT",
		status: "rejected",
	});
});
