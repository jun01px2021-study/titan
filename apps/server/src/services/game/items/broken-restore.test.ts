// The weapons a break deleted before #1599 come back as Broken: the same copy,
// for the player who had it, once.
//
// Run: bun test src/services/game/items/broken-restore.test.ts (test env, see BRIEF)
import { beforeAll, beforeEach, describe, expect, test } from "bun:test";
import {
	GameEventModel,
	InventoryItemModel,
	ItemHistoryModel,
	mongoose,
	ProfileModel,
	StoreItemModel,
} from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";
import type { KeptWeapon } from "@hype/game-contract";

import type { App } from "../../../app";
import { endCopy } from "../../inventory/item-gateway";
import { clearGameDb, setupGameTests } from "../testing/setup";
import { createSimServer, type SimServer } from "../testing/sim";
import { restoreBrokenWeapons } from "./broken-restore";

const A = "76561198000004321";

const MINIGUN: KeptWeapon = {
	attrs: [{ id: 2, value: 1.5 }],
	classType: 6,
	defindex: 15,
	durability: 700,
	entityClass: "tf_weapon_minigun",
	from: { map: "mvm_coaltown", wave: 3 },
	slot: 0,
	source: "giant",
	title: "Giant Heavy's Minigun",
};

let app: App;
let sim: SimServer;

beforeAll(async () => {
	app = await setupGameTests([
		"FoundEntry",
		"InventoryItem",
		"ItemHistory",
		"StoreItem",
	]);
}, 120_000);

beforeEach(async () => {
	await clearGameDb();
	sim = await createSimServer(app);
	sim.connect(A);
	await sim.flush();
});

const copyOf = (id: string) => InventoryItemModel.findById(id).lean();

/** A weapon A picks up in game; its copy. */
async function kept() {
	const row = sim.emit("items.weapon.keep", A, { ...MINIGUN });
	const { results } = await sim.flush();
	const answer = results.get(sim.eventId(row.seq))?.result;
	const { inventoryId } = answer as { inventoryId: string };
	const copy = await copyOf(inventoryId);
	if (!copy) {
		throw new Error("the weapon was not kept");
	}
	return copy;
}

/** A weapon that broke the way it did before #1599: the copy is deleted. */
async function deletedByBreak() {
	const copy = await kept();
	await withTransaction((session) =>
		endCopy(
			{ _id: copy._id, userId: copy.userId },
			{
				event: "destroyed",
				ref: { id: new mongoose.Types.ObjectId(), type: "GameEvent" },
				via: "worn-out",
			},
			session
		)
	);
	expect(await copyOf(String(copy._id))).toBeNull();
	return copy;
}

/** The test's weapons break now, long after the real cutoff may have passed. */
const run = (write: boolean) =>
	restoreBrokenWeapons({ before: new Date(Date.now() + 60_000), write });

const eventsOf = async (serial: number | null | undefined) => {
	const entries = await ItemHistoryModel.find({ serial })
		.sort({ seq: 1 })
		.lean();
	return entries.map(({ event, via }) => (via ? `${event}:${via}` : event));
};

describe("restoring weapons a break deleted", () => {
	test("a dry run counts them and writes nothing", async () => {
		const { serial } = await deletedByBreak();
		await deletedByBreak();
		expect(await run(false)).toEqual({
			already: 0,
			failed: [],
			found: 2,
			leftOut: { "no pickup saved": 0, "no player": 0 },
			players: 1,
			restored: 0,
			toRestore: 2,
		});
		expect(await InventoryItemModel.countDocuments({})).toBe(0);
		expect(await eventsOf(serial)).toEqual(["created", "destroyed:worn-out"]);
	});

	test("the same copy comes back Broken, with its number and stats", async () => {
		const before = await deletedByBreak();
		expect(await run(true)).toMatchObject({ failed: [], restored: 1 });
		const after = await copyOf(String(before._id));
		expect(after?.serial).toBe(before.serial as number);
		expect(String(after?.userId)).toBe(String(before.userId));
		expect(String(after?.itemId)).toBe(String(before.itemId));
		expect(after?.steamId).toBe(A);
		expect(after?.unseen).toBe(true);
		const { brokenAt, durability, ...weapon } = after?.weapon ?? {};
		const { durability: left, ...was } = before.weapon ?? {};
		expect(left).toBe(700);
		expect(durability).toBe(0);
		expect(brokenAt).toBeInstanceOf(Date);
		expect(weapon).toEqual(was);
		expect(await eventsOf(before.serial)).toEqual([
			"created",
			"destroyed:worn-out",
			"broken:restored",
		]);
	});

	test("a second run finds nothing left to do", async () => {
		const { serial } = await deletedByBreak();
		await run(true);
		expect(await run(true)).toMatchObject({
			already: 1,
			found: 1,
			restored: 0,
			toRestore: 0,
		});
		expect(await InventoryItemModel.countDocuments({ serial })).toBe(1);
		expect(await eventsOf(serial)).toHaveLength(3);
	});

	test("two runs at once put it back once", async () => {
		const { serial } = await deletedByBreak();
		const runs = await Promise.all([run(true), run(true)]);
		expect(runs.reduce((sum, { restored }) => sum + restored, 0)).toBe(1);
		expect(await InventoryItemModel.countDocuments({ serial })).toBe(1);
		expect(await eventsOf(serial)).toHaveLength(3);
	});

	test("its item is made again when it is gone", async () => {
		const { _id } = await deletedByBreak();
		await StoreItemModel.deleteMany({});
		expect((await run(true)).restored).toBe(1);
		const copy = await copyOf(String(_id));
		const item = await StoreItemModel.findById(copy?.itemId).lean();
		expect(item?.name).toBe(MINIGUN.title);
	});

	test("a break after the cutoff and any other end are left alone", async () => {
		await deletedByBreak();
		const sold = await kept();
		await withTransaction((session) =>
			endCopy(
				{ _id: sold._id },
				{ event: "destroyed", via: "deleted" },
				session
			)
		);
		expect((await run(false)).found).toBe(1);
		const past = new Date(Date.now() - 60 * 60_000);
		expect(
			await restoreBrokenWeapons({ before: past, write: true })
		).toMatchObject({ found: 0, restored: 0 });
	});

	test("one without its pickup or its player is counted, not guessed", async () => {
		await deletedByBreak();
		await ProfileModel.deleteMany({ steamId: A });
		expect((await run(true)).leftOut).toEqual({
			"no pickup saved": 0,
			"no player": 1,
		});
		await clearGameDb();
		sim = await createSimServer(app);
		sim.connect(A);
		await sim.flush();
		await deletedByBreak();
		await GameEventModel.deleteMany({ type: "items.weapon.keep" });
		expect(await run(true)).toMatchObject({
			leftOut: { "no pickup saved": 1, "no player": 0 },
			restored: 0,
			toRestore: 0,
		});
		expect(await InventoryItemModel.countDocuments({})).toBe(0);
	});
});
