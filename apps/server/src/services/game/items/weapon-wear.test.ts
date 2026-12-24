// `items.weapon.wear` (#1599): the durability of a kept weapon only goes down,
// and only a report that says the weapon broke breaks the copy, once. A broken
// weapon is never deleted, and nothing can be done with it. Late, repeated and
// wrong reports never cost a player their weapon.
//
// Run: bun test src/services/game/items/weapon-wear.test.ts (test env, see BRIEF)
import { beforeAll, beforeEach, describe, expect, test } from "bun:test";
import { weaponSlotId } from "@hype/contracts/weapon-loadout";
import {
	InventoryItemModel,
	ItemHistoryModel,
	LoadoutSlotModel,
	mongoose,
	ProfileModel,
	UserModel,
} from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";
import type { KeptWeapon } from "@hype/game-contract";

import type { App } from "../../../app";
import {
	endCopies,
	endCopy,
	handOver,
	moveToMarket,
} from "../../inventory/item-gateway";
import { holdFromInventory } from "../../inventory/item-gateway-hold";
import { wrapInParcel } from "../../inventory/item-gateway-parcel";
import { wrapCopy } from "../../inventory/item-gateway-wrap";
import { consume, deleteItem, sellItem } from "../../inventory/items";
import { setWeapon } from "../../inventory/loadout-weapons";
import { clearGameDb, setupGameTests } from "../testing/setup";
import { createSimServer, type SimServer } from "../testing/sim";

const A = "76561198000004321";
const B = "76561198000000001";

let app: App;
let sim: SimServer;

beforeAll(async () => {
	app = await setupGameTests(["FoundEntry", "LoadoutSlot", "StoreItem"]);
}, 120_000);

beforeEach(async () => {
	await clearGameDb();
	sim = await createSimServer(app);
	sim.connect(A);
	await sim.flush();
});

const MINIGUN: KeptWeapon = {
	attrs: [{ id: 2, value: 1.5 }],
	classType: 6,
	defindex: 15,
	entityClass: "tf_weapon_minigun",
	slot: 0,
	source: "giant",
	title: "Giant Heavy's Minigun",
};

async function run(
	type: string,
	steamId: string,
	payload: Record<string, unknown>
) {
	const row = sim.emit(type, steamId, payload);
	const { results } = await sim.flush();
	return results.get(sim.eventId(row.seq));
}

/** A weapon kept in game by A; its inventory id. */
async function kept(weapon: Partial<KeptWeapon> = {}): Promise<string> {
	const res = await run("items.weapon.keep", A, { ...MINIGUN, ...weapon });
	expect(res?.status).toBe("applied");
	const result = res?.result as { inventoryId: string } | undefined;
	return result?.inventoryId ?? "";
}

const wear = (
	inventoryId: string,
	durability: number,
	{ broken = false, steamId = A } = {}
) => run("items.weapon.wear", steamId, { broken, durability, inventoryId });

const stored = async (id: string) =>
	(await InventoryItemModel.findById(id).lean())?.weapon?.durability;

/** The history entries of weapons that broke. */
const wornOut = () =>
	ItemHistoryModel.find({ event: "broken" }, { location: 1, via: 1 }).lean();

const destroyed = () => ItemHistoryModel.countDocuments({ event: "destroyed" });

/** Pick the Heavy primary copy in the active preset (0). */
async function pick(inventoryId: string) {
	const copy = await InventoryItemModel.findById(inventoryId).lean();
	await LoadoutSlotModel.create({
		inventoryId,
		itemId: copy?.itemId,
		preset: 0,
		slot: weaponSlotId(MINIGUN.classType, MINIGUN.slot),
		steamId: A,
		userId: copy?.userId,
	});
}

async function gameWeapons() {
	const res = await sim.request("GET", `/players/${A}/weapons`);
	expect(res.status).toBe(200);
	const body = (await res.json()) as {
		weapons: { durability: number; inventoryId: string }[];
	};
	return body.weapons.map((w) => [w.inventoryId, w.durability]);
}

describe("items.weapon.wear", () => {
	test("durability goes down; a repeated or higher report changes nothing", async () => {
		const id = await kept({ durability: 800, maxDurability: 900 });
		expect(await wear(id, 500)).toMatchObject({
			result: { broken: false, durability: 500 },
			status: "applied",
		});
		for (const late of [500, 700, 100_000]) {
			// biome-ignore lint/performance/noAwaitInLoops: one report after the other
			expect(await wear(id, late)).toMatchObject({
				result: { broken: false, durability: 500 },
				status: "applied",
			});
		}
		expect(await stored(id)).toBe(500);
	});

	test("a copy kept without wear starts full", async () => {
		const id = await kept();
		expect((await wear(id, 900))?.result).toMatchObject({ durability: 900 });
		expect(await stored(id)).toBeUndefined();
		expect((await wear(id, 899))?.result).toMatchObject({ durability: 899 });
		expect(await stored(id)).toBe(899);
	});

	test("reports of one batch in any order leave the lowest number", async () => {
		const id = await kept();
		for (const durability of [300, 700, 450]) {
			sim.emit("items.weapon.wear", A, {
				broken: false,
				durability,
				inventoryId: id,
			});
		}
		await sim.drain();
		expect(await stored(id)).toBe(300);
	});

	test("another player's copy is refused", async () => {
		const id = await kept();
		sim.connect(B);
		await sim.flush();
		for (const broken of [false, true]) {
			// biome-ignore lint/performance/noAwaitInLoops: one report after the other
			expect(await wear(id, 0, { broken, steamId: B })).toMatchObject({
				code: "NOT_OWNED",
				status: "rejected",
			});
		}
		expect(await InventoryItemModel.countDocuments({ _id: id })).toBe(1);
		expect(await stored(id)).toBeUndefined();
	});

	test("durability 0 without broken keeps the copy at 1", async () => {
		const id = await kept();
		expect((await wear(id, 0))?.result).toEqual({
			broken: false,
			durability: 1,
		});
		expect(await stored(id)).toBe(1);
		expect(await wornOut()).toEqual([]);
	});

	test("broken keeps the copy as Broken and drops its pick, once, with one history entry", async () => {
		const id = await kept();
		const other = await kept();
		await pick(id);
		expect(await gameWeapons()).toEqual([[id, 900]]);

		expect(await wear(id, 0, { broken: true })).toMatchObject({
			result: { broken: true, durability: 0 },
			status: "applied",
		});
		const copy = await InventoryItemModel.findById(id).lean();
		const brokenAt = copy?.weapon?.brokenAt;
		expect(brokenAt).toBeInstanceOf(Date);
		expect(copy?.weapon?.durability).toBe(0);
		expect(await wornOut()).toMatchObject([
			{ location: "inventory", via: "worn-out" },
		]);
		expect(await destroyed()).toBe(0);
		// The other copy of the same name does not take its place.
		expect(await gameWeapons()).toEqual([]);
		expect(await LoadoutSlotModel.countDocuments({})).toBe(0);

		// Late reports, higher ones too, change nothing on a broken weapon.
		for (const [durability, broken] of [
			[0, true],
			[0, false],
			[700, false],
		] as const) {
			// biome-ignore lint/performance/noAwaitInLoops: one report after the other
			expect(await wear(id, durability, { broken })).toMatchObject({
				result: { broken: false, durability: 0 },
				status: "applied",
			});
		}
		expect(await wornOut()).toHaveLength(1);
		const after = await InventoryItemModel.findById(id).lean();
		expect(after?.weapon).toMatchObject({ brokenAt, durability: 0 });
		expect(await InventoryItemModel.exists({ _id: other })).not.toBeNull();
	});

	test("a broken report sent twice at once breaks the copy once", async () => {
		const id = await kept();
		sim.emit("items.weapon.wear", A, {
			broken: true,
			durability: 0,
			inventoryId: id,
		});
		await sim.flush({ concurrent: 3 });
		await sim.drain();
		expect(await stored(id)).toBe(0);
		expect(await wornOut()).toHaveLength(1);
	});

	test("nothing can be done with a broken weapon", async () => {
		const id = await kept();
		expect((await wear(id, 0, { broken: true }))?.result).toMatchObject({
			broken: true,
		});
		const copy = await InventoryItemModel.findById(id).lean();
		if (!copy) {
			throw new Error("the broken weapon is gone");
		}
		// The items of a new account are on hold (#483).
		await UserModel.updateOne(
			{ _id: copy.userId },
			{ $set: { createdAt: new Date("2020-01-01") } }
		);
		const owner = { steamId: A, userId: copy.userId };
		const other = new mongoose.Types.ObjectId();
		const ref = { id: other, type: "Test" };
		const end = { event: "used", via: "applied" } as const;
		const { classType, slot } = MINIGUN;

		// What a player asks for says why.
		const refusals = [
			() => setWeapon(owner, 0, classType, slot, id),
			() => sellItem(owner, id),
			() => deleteItem(owner, id),
			() => withTransaction((session) => consume(owner, id, session, end)),
		];
		for (const refused of refusals) {
			// biome-ignore lint/performance/noAwaitInLoops: one try after the other
			const error = await refused().then(
				() => null,
				(e: { code?: string }) => e
			);
			expect(error?.code).toBe("ITEM_BROKEN");
		}

		// The gateway itself never lets it go: use, craft, trade, sale, game, gift.
		await withTransaction(async (session) => {
			const mine = { _id: copy._id, userId: copy.userId };
			expect(await endCopy(mine, end, session)).toBeNull();
			expect(await endCopies(copy.userId, [id], end, session)).toEqual([]);
			const to = { userId: other };
			const how = { event: "traded", ref } as const;
			expect(await handOver(id, copy.userId, to, how, session)).toBeNull();
			const listing = { id: other, price: 100 };
			expect(await moveToMarket(mine, listing, session)).toBeNull();
			const hold = { refId: other, refType: "Coinflip" };
			const held = await holdFromInventory(copy.userId, [id], hold, session);
			expect(held).toBeNull();
			expect(await wrapInParcel(copy.userId, [id], ref, session)).toBeNull();
			expect(await wrapCopy(id, copy.userId, ref, session)).toBeNull();
		});

		expect(await InventoryItemModel.findById(id).lean()).toEqual(copy);
		expect(await gameWeapons()).toEqual([]);
		expect(await LoadoutSlotModel.countDocuments({})).toBe(0);
		expect(await destroyed()).toBe(0);
	});

	test("a bad payload never breaks the copy", async () => {
		const id = await kept();
		const bad = [
			{ broken: true, durability: 5, inventoryId: id },
			{ broken: true, inventoryId: id },
			{ broken: "true", durability: 0, inventoryId: id },
			{ broken: true, durability: 0, extra: 1, inventoryId: id },
			{ durability: 0, inventoryId: id },
		];
		for (const payload of bad) {
			// biome-ignore lint/performance/noAwaitInLoops: one report after the other
			const res = await run("items.weapon.wear", A, payload);
			expect(res?.status).toBe("rejected");
		}
		expect(await InventoryItemModel.countDocuments({ _id: id })).toBe(1);
		expect(await stored(id)).toBeUndefined();
	});

	test("a Legend's weapon never wears or breaks", async () => {
		const id = await kept({ source: "legend" });
		for (const broken of [false, true]) {
			// biome-ignore lint/performance/noAwaitInLoops: one report after the other
			expect(await wear(id, 0, { broken })).toMatchObject({
				code: "NOT_WEARABLE",
				status: "rejected",
			});
		}
		expect(await InventoryItemModel.countDocuments({ _id: id })).toBe(1);
		expect(await stored(id)).toBeUndefined();
	});

	test("a wrapped weapon does not break", async () => {
		const id = await kept();
		const profile = await ProfileModel.findOne({ steamId: A }).lean();
		await InventoryItemModel.updateOne(
			{ _id: id },
			{ $set: { wrap: { at: new Date(), by: profile?.userId } } }
		);
		expect(await wear(id, 0, { broken: true })).toMatchObject({
			code: "ITEM_WRAPPED",
			status: "rejected",
		});
		expect(await InventoryItemModel.countDocuments({ _id: id })).toBe(1);
	});

	test("a report sent after the player left still counts", async () => {
		const id = await kept();
		const sessionId = sim.sessionOf(A);
		sim.disconnect(A);
		await sim.flush();
		if (!sessionId) {
			throw new Error("no session");
		}
		// The outbox row carries the session it was made in.
		sim.state.sessions.set(A, sessionId);
		expect(await wear(id, 250)).toMatchObject({
			result: { broken: false, durability: 250 },
			status: "applied",
		});
	});
});
