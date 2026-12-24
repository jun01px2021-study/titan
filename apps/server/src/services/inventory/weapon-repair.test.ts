// The Weapon Repair Kit (#1658): what each roll does, what a kit refuses, one
// kit for one repair, and wear the game reports late never undoes a repair. And
// the Weapon Reinforcement Kit (#1844): durability over 100%, and its limit.
//
// Run: bun test src/services/inventory/weapon-repair.test.ts (test env, see BRIEF)
import { beforeAll, beforeEach, describe, expect, test } from "bun:test";
import { WEAPON_KITS, type WeaponKitKind } from "@hype/contracts/weapon-kits";
import { weaponSlotId } from "@hype/contracts/weapon-loadout";
import {
	InventoryItemModel,
	LoadoutSlotModel,
	StoreItemModel,
	UserModel,
} from "@hype/db";
import type { KeptWeapon } from "@hype/game-contract";

import type { App } from "../../app";
import { clearGameDb, setupGameTests } from "../game/testing/setup";
import { createSimServer, type SimServer } from "../game/testing/sim";
import { invalidateStoreCatalog } from "./catalog-cache";
import type { Owner } from "./items";
import { grantItems } from "./testing";
import { ensureWeaponKitItems } from "./weapon-kit-items";
import { reinforceWeapon } from "./weapon-reinforce";
import { repairWeapon } from "./weapon-repair";

const A = "76561198000004321";

const MINIGUN: KeptWeapon = {
	attrs: [{ id: 2, value: 1.5 }],
	classType: 6,
	defindex: 15,
	entityClass: "tf_weapon_minigun",
	slot: 0,
	source: "giant",
	title: "Giant Heavy's Minigun",
};
const FULL = 900;

// The rolls of a weapon with the normal chances: 10, 55, 20 and 15 percent.
const MASTERWORK = 0.05;
const SUCCESS = 0.3;
const POOR = 0.7;
const FAILED = 0.9;

let app: App;
let sim: SimServer;
let owner: Owner;

beforeAll(async () => {
	app = await setupGameTests(["FoundEntry", "LoadoutSlot", "StoreItem"]);
}, 120_000);

beforeEach(async () => {
	await clearGameDb();
	await ensureWeaponKitItems();
	invalidateStoreCatalog();
	sim = await createSimServer(app);
	sim.connect(A);
	await sim.flush();
	const user = await UserModel.findOne({ steamId: A }).lean();
	if (!user?._id) {
		throw new Error("the player has no account");
	}
	owner = { steamId: A, userId: user._id };
});

async function run(type: string, payload: Record<string, unknown>) {
	const row = sim.emit(type, A, payload);
	const { results } = await sim.flush();
	return results.get(sim.eventId(row.seq));
}

/** A weapon A kept in game with this much left; its inventory id. */
async function worn(
	durability: number,
	weapon: Partial<KeptWeapon> = {}
): Promise<string> {
	const res = await run("items.weapon.keep", { ...MINIGUN, ...weapon });
	expect(res?.status).toBe("applied");
	const result = res?.result as { inventoryId: string } | undefined;
	const id = result?.inventoryId ?? "";
	await InventoryItemModel.updateOne(
		{ _id: id },
		{
			$set: { "weapon.durability": durability, "weapon.maxDurability": FULL },
		}
	);
	return id;
}

async function giveKit(kind: WeaponKitKind = "repair"): Promise<string> {
	const kit = await StoreItemModel.findOne({
		legacyId: WEAPON_KITS[kind].legacyId,
	}).lean();
	if (!kit) {
		throw new Error("the kit is not in the catalog");
	}
	const [id] = await grantItems(owner, kit._id);
	return String(id);
}

const stored = async (id: string) =>
	(await InventoryItemModel.findById(id).lean())?.weapon;

const has = async (id: string) =>
	(await InventoryItemModel.exists({ _id: id })) !== null;

const repair = (itemId: string, toolId: string, rand?: number) =>
	repairWeapon({ ...owner, itemId, toolId }, rand);

/** The code a repair is refused with, or null when it went through. */
const refusal = (itemId: string, toolId: string) =>
	repair(itemId, toolId, SUCCESS).then(
		() => null,
		(error: { code?: string }) => error.code
	);

describe("a Weapon Repair Kit", () => {
	test("gives back what the roll says and is spent each time", async () => {
		const rolls = [
			[MASTERWORK, "masterwork", FULL],
			[SUCCESS, "success", 550],
			[POOR, "poor", 280],
			[FAILED, "failed", 100],
		] as const;
		for (const [rand, outcome, left] of rolls) {
			// biome-ignore lint/performance/noAwaitInLoops: one repair after the other
			const id = await worn(100);
			const kit = await giveKit();
			const done = await repair(id, kit, rand);
			expect(done).toMatchObject({
				after: { left, max: FULL },
				before: { left: 100, max: FULL },
				itemId: id,
				outcome,
			});
			expect((await stored(id))?.durability).toBe(left);
			expect(await has(kit)).toBe(false);
		}
	});

	test("never fills a weapon over its full durability", async () => {
		const id = await worn(700);
		await repair(id, await giveKit(), SUCCESS);
		expect((await stored(id))?.durability).toBe(FULL);
	});

	test("fails more often on an Exotic weapon", async () => {
		const id = await worn(100);
		await InventoryItemModel.updateOne(
			{ _id: id },
			{ $set: { "weapon.rarity": "Exotic" } }
		);
		// 10, 35, 20 and 35 percent: this roll is a Success on other weapons.
		expect((await repair(id, await giveKit(), 0.5)).outcome).toBe("poor");
		expect((await repair(id, await giveKit(), POOR)).outcome).toBe("failed");
	});

	test("works on a weapon with random stats", async () => {
		const id = await worn(100, { source: "robot" });
		await InventoryItemModel.updateOne(
			{ _id: id },
			{ $set: { "weapon.maxDurability": 400, "weapon.source": "find" } }
		);
		expect((await repair(id, await giveKit(), SUCCESS)).after).toMatchObject({
			left: 300,
			max: 400,
		});
	});

	test("is refused and kept on a full, a broken and a Legend's weapon", async () => {
		const kit = await giveKit();
		const full = await worn(FULL);
		expect(await refusal(full, kit)).toBe("FULL_DURABILITY");

		const broken = await worn(5);
		const payload = { broken: true, durability: 0, inventoryId: broken };
		expect((await run("items.weapon.wear", payload))?.status).toBe("applied");
		expect(await refusal(broken, kit)).toBe("ITEM_BROKEN");

		const legend = await worn(100);
		await InventoryItemModel.updateOne(
			{ _id: legend },
			{ $set: { "weapon.source": "legend" } }
		);
		expect(await refusal(legend, kit)).toBe("NOT_REPAIRABLE");

		expect(await refusal(kit, kit)).toBe("NOT_REPAIRABLE");
		expect(await has(kit)).toBe(true);
	});

	test("nothing else repairs a weapon", async () => {
		const id = await worn(100);
		const other = await worn(200);
		expect(await refusal(id, other)).toBe("NOT_A_WEAPON_KIT");
		expect((await stored(id))?.durability).toBe(100);
		expect(await has(other)).toBe(true);
	});

	test("one kit used twice at once repairs once", async () => {
		const first = await worn(100);
		const second = await worn(100);
		const kit = await giveKit();
		const tries = await Promise.allSettled([
			repair(first, kit, SUCCESS),
			repair(second, kit, SUCCESS),
		]);
		expect(tries.filter((t) => t.status === "fulfilled")).toHaveLength(1);
		const left = [await stored(first), await stored(second)].map(
			(weapon) => weapon?.durability ?? 0
		);
		expect(left.sort((a, b) => a - b)).toEqual([100, 550]);
	});
});

/** The game reports the wear of a copy. */
const wear = (inventoryId: string, durability: number, more = {}) =>
	run("items.weapon.wear", {
		broken: false,
		durability,
		inventoryId,
		...more,
	});

describe("wear after a repair", () => {
	test("a report from before the repair changes nothing", async () => {
		const id = await worn(100);
		await repair(id, await giveKit(), SUCCESS);
		// An older plugin sends no number, and so does wear from before the first.
		expect((await wear(id, 40))?.result).toEqual({
			broken: false,
			durability: 550,
		});
		expect((await wear(id, 40, { repairs: 0 }))?.status).toBe("applied");
		expect((await wear(id, 0, { broken: true }))?.result).toEqual({
			broken: false,
			durability: 550,
		});
		expect(await stored(id)).toMatchObject({ durability: 550, repairs: 1 });
	});

	test("a report from after it wears the weapon down again", async () => {
		const id = await worn(100);
		await repair(id, await giveKit(), SUCCESS);
		expect((await wear(id, 500, { repairs: 1 }))?.result).toEqual({
			broken: false,
			durability: 500,
		});
		expect((await stored(id))?.durability).toBe(500);
	});

	test("a failed repair keeps the wear reports as they were", async () => {
		const id = await worn(100);
		await repair(id, await giveKit(), FAILED);
		expect((await wear(id, 90))?.result).toMatchObject({ durability: 90 });
	});

	test("the game gets the new durability with the repair's number", async () => {
		const id = await worn(100);
		const copy = await InventoryItemModel.findById(id).lean();
		await LoadoutSlotModel.create({
			inventoryId: id,
			itemId: copy?.itemId,
			preset: 0,
			slot: weaponSlotId(MINIGUN.classType, MINIGUN.slot),
			steamId: A,
			userId: owner.userId,
		});
		// In a mate's hands: not a pick, but a server can have it.
		const lent = await worn(100);
		await repair(id, await giveKit(), SUCCESS);
		await repair(lent, await giveKit(), MASTERWORK);
		const res = await sim.request("GET", `/players/${A}/weapons`);
		expect(await res.json()).toMatchObject({
			weapons: [{ durability: 550, inventoryId: id, repairs: 1 }],
			wear: [
				{ durability: FULL, inventoryId: lent, repairs: 1 },
				{ durability: 550, inventoryId: id, repairs: 1 },
			],
		});
	});
});

describe("a Weapon Reinforcement Kit", () => {
	const reinforce = (itemId: string, toolId: string) =>
		reinforceWeapon({ ...owner, itemId, toolId });
	/** The code it is refused with, or null when it went through. */
	const refused = (itemId: string, toolId: string) =>
		reinforce(itemId, toolId).then(
			() => null,
			(error: { code?: string }) => error.code
		);

	test("adds half of the full durability, up to 200%", async () => {
		const id = await worn(FULL);
		expect(await reinforce(id, await giveKit("reinforce"))).toMatchObject({
			after: { left: 1350, max: FULL, name: "Reinforced", percent: 150 },
			before: { left: FULL, percent: 100 },
			itemId: id,
			message: "Reinforced. Your weapon is at 150% now.",
		});
		await reinforce(id, await giveKit("reinforce"));
		expect(await stored(id)).toMatchObject({ durability: 1800, repairs: 2 });

		const kit = await giveKit("reinforce");
		expect(await refused(id, kit)).toBe("DURABILITY_LIMIT");
		expect((await wear(id, 1400, { repairs: 2 }))?.status).toBe("applied");
		expect(await refused(id, kit)).toBe("DURABILITY_LIMIT");
		expect((await stored(id))?.durability).toBe(1400);
		expect(await has(kit)).toBe(true);
	});

	test("is refused and kept on a worn, a broken and a Legend's weapon", async () => {
		const kit = await giveKit("reinforce");
		expect(await refused(await worn(FULL - 1), kit)).toBe("WEAPON_WORN");

		const broken = await worn(5);
		await wear(broken, 0, { broken: true });
		expect(await refused(broken, kit)).toBe("ITEM_BROKEN");

		const legend = await worn(FULL);
		await InventoryItemModel.updateOne(
			{ _id: legend },
			{ $set: { "weapon.source": "legend" } }
		);
		expect(await refused(legend, kit)).toBe("NOT_REPAIRABLE");
		expect(await has(kit)).toBe(true);
	});

	test("the two kits do not do each other's work", async () => {
		const id = await worn(FULL);
		expect(await refused(id, await giveKit())).toBe("NOT_A_WEAPON_KIT");
		const other = await worn(100);
		expect(await refusal(other, await giveKit("reinforce"))).toBe(
			"NOT_A_WEAPON_KIT"
		);
		// A Repair Kit never lowers a reinforced weapon.
		await reinforce(id, await giveKit("reinforce"));
		expect(await refusal(id, await giveKit())).toBe("FULL_DURABILITY");
		expect((await stored(id))?.durability).toBe(1350);
	});

	test("one kit used twice at once reinforces once", async () => {
		const first = await worn(FULL);
		const second = await worn(FULL);
		const kit = await giveKit("reinforce");
		const codes = await Promise.all([
			refused(first, kit),
			refused(second, kit),
		]);
		expect(codes.filter((code) => code === null)).toHaveLength(1);
		const left = [await stored(first), await stored(second)].map(
			(weapon) => weapon?.durability ?? 0
		);
		expect(left.sort((a, b) => a - b)).toEqual([FULL, 1350]);
	});

	test("the extra wears off, and a late report does not take it", async () => {
		const id = await worn(FULL);
		await reinforce(id, await giveKit("reinforce"));
		expect((await wear(id, FULL - 10))?.result).toMatchObject({
			durability: 1350,
		});
		// The game has the number over full, and counts down from it.
		const res = await sim.request("GET", `/players/${A}/weapons`);
		expect(await res.json()).toMatchObject({
			wear: [{ durability: 1350, inventoryId: id, repairs: 1 }],
		});
		for (const durability of [1000, 850]) {
			// biome-ignore lint/performance/noAwaitInLoops: one report after the other
			const report = await wear(id, durability, { repairs: 1 });
			expect(report?.result).toEqual({ broken: false, durability });
			expect((await stored(id))?.durability).toBe(durability);
		}
	});
});
