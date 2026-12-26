// Items gain levels while they are equipped (#300): a second on a team is one
// XP and a kill 30, for every item the played class wears, once, and nothing
// while AFK, watching, on a developer's server or for a copy without a level.
//
// Run: bun test src/services/game/economy/item-play.test.ts
import { describe, expect, test } from "bun:test";
import { ITEM_MAX_LEVEL, itemXpForLevel } from "@hype/contracts/item-xp";
import { ITEM_XP_PER_KILL } from "@hype/contracts/item-xp-rules";
import { loadoutLayer } from "@hype/contracts/preset-ids";
import {
	BANK_COPY_FIELDS,
	GameLoadoutRollModel,
	InventoryItemModel,
	ITEM_COPY_FIELDS,
	LoadoutSlotModel,
	ProfileModel,
} from "@hype/db";
import { loadoutSlotKeyOf } from "@hype/game-contract";

import { giveCopy, makeStoreItem } from "../../inventory/history-test-helpers";
import { equipItem } from "../../inventory/loadout";
import { rollSlotId } from "../../inventory/loadout-random";
import { changePreset } from "../../inventory/presets/edit";
import type { SimServer } from "../testing/sim";
import { A, setupEconomyTests, simServer } from "./economy.fixtures";
import { ITEM_XP_BATCH } from "./item-play";
import { accrualOf, playerOf } from "./pet.fixtures";

setupEconomyTests();

const JOINED = 560;
const TRAIL_SLOT = 16;
const OTHER_PRESET = 5;
const MEDIC = 5;
const SPY = 8;

/** A server with A on it for long enough to report 540 seconds. */
async function start(options?: Parameters<typeof simServer>[0]) {
	const sim = await simServer(options);
	const now = sim.now();
	sim.connect(A, "Player", now - JOINED);
	await sim.flush();
	return { now, sim };
}

/** Send one counter report over [from, to]. */
async function report(
	sim: SimServer,
	counters: Record<string, number>,
	window: { from: number; to: number },
	options?: Parameters<SimServer["flush"]>[0]
) {
	for (const [key, delta] of Object.entries(counters)) {
		sim.counter(A, key, delta);
	}
	sim.flushCounters(A, window);
	await sim.flush(options);
}

/** A copy of A at this level, not worn. */
async function copyOf(
	progress: { level?: number; levelXp?: number },
	type = "Trail"
): Promise<string> {
	const item = await makeStoreItem({ name: `Test ${type}`, type });
	const { id } = await giveCopy(await playerOf(A), item._id);
	await InventoryItemModel.updateOne({ _id: id }, { $set: progress });
	return id;
}

async function wornTrail(
	progress: { level?: number; levelXp?: number },
	preset = 0
): Promise<string> {
	const id = await copyOf(progress);
	await equipItem(await playerOf(A), id, preset, TRAIL_SLOT);
	return id;
}

const progressOf = async (id: string) => {
	const row = await InventoryItemModel.findById(id).lean();
	return { level: row?.level, xp: row?.levelXp };
};

describe("play time with an equipped item", () => {
	test("is one XP a second, and a full level starts the next", async () => {
		const { now, sim } = await start();
		const needed = itemXpForLevel(5);
		const id = await wornTrail({ level: 5, levelXp: needed - 400 });
		await report(sim, { "playtime:red": 540 }, { from: now - 540, to: now });
		expect(await progressOf(id)).toEqual({ level: 6, xp: 140 });
		expect((await accrualOf(A)).itemXp).toBe(0);
	});

	test("waits until five minutes are together", async () => {
		const { now, sim } = await start();
		const id = await wornTrail({ level: 5 });
		const between = now - 300;
		await report(
			sim,
			{ "playtime:red": 240 },
			{ from: now - 540, to: between }
		);
		expect(240).toBeLessThan(ITEM_XP_BATCH);
		expect(await progressOf(id)).toEqual({ level: 5, xp: undefined });
		expect((await accrualOf(A)).itemXp).toBe(240);
		await report(sim, { "playtime:blu": 120 }, { from: between, to: now });
		expect(await progressOf(id)).toEqual({ level: 5, xp: 360 });
		expect((await accrualOf(A)).itemXp).toBe(0);
	});

	test("counts once when the report is sent again", async () => {
		const { now, sim } = await start();
		const id = await wornTrail({ level: 5 });
		await report(
			sim,
			{ "playtime:red": 540 },
			{ from: now - 540, to: now },
			{ duplicate: true }
		);
		expect(await progressOf(id)).toEqual({ level: 5, xp: 540 });
	});

	test("stops at the highest level", async () => {
		const { now, sim } = await start();
		const last = ITEM_MAX_LEVEL - 1;
		const id = await wornTrail({
			level: last,
			levelXp: itemXpForLevel(last) - 1,
		});
		await report(sim, { "playtime:red": 540 }, { from: now - 540, to: now });
		expect(await progressOf(id)).toEqual({ level: ITEM_MAX_LEVEL, xp: 0 });
	});
});

test("a kill is worth 30 XP, paid with the next play time", async () => {
	const { now, sim } = await start();
	const id = await wornTrail({ level: 5 });
	await report(sim, { "xp:kill": 60_000 }, { from: now - 540, to: now - 420 });
	expect((await accrualOf(A)).itemXp).toBe(2 * ITEM_XP_PER_KILL);
	expect((await progressOf(id)).xp).toBeUndefined();
	await report(sim, { "playtime:red": 300 }, { from: now - 420, to: now });
	expect((await progressOf(id)).xp).toBe(300 + 2 * ITEM_XP_PER_KILL);
});

describe("nothing is earned", () => {
	const all = { from: 540, to: 0 };
	const cases: [string, Record<string, number>][] = [
		["while AFK", { "playtime:afk": 540, "playtime:red": 540 }],
		["while watching", { "playtime:spectator": 540 }],
		["for a kill on an AFK player", { "xp:kill:afkVictim": 60_000 }],
		["for a kill while AFK", { "xp:kill:afk": 60_000 }],
	];
	for (const [when, counters] of cases) {
		test(when, async () => {
			const { now, sim } = await start();
			const id = await wornTrail({ level: 5 });
			await report(sim, counters, { from: now - all.from, to: now - all.to });
			expect((await progressOf(id)).xp).toBeUndefined();
			expect((await accrualOf(A)).itemXp ?? 0).toBe(0);
		});
	}

	test("on a developer's server", async () => {
		const { now, sim } = await start({ devSteamIds: [A], trust: "dev" });
		const id = await wornTrail({ level: 5 });
		await report(sim, { "playtime:red": 540 }, { from: now - 540, to: now });
		expect((await progressOf(id)).xp).toBeUndefined();
	});
});

describe("which copies gain", () => {
	test("only what the active preset wears, and only with a level", async () => {
		const { now, sim } = await start();
		const bag = await copyOf({ level: 5 });
		const other = await wornTrail({ level: 5 }, OTHER_PRESET);
		const plain = await wornTrail({});
		await report(sim, { "playtime:red": 540 }, { from: now - 540, to: now });
		expect((await progressOf(bag)).xp).toBeUndefined();
		expect((await progressOf(other)).xp).toBeUndefined();
		expect(await progressOf(plain)).toEqual({
			level: undefined,
			xp: undefined,
		});
		// It is not saved for what they put on later.
		expect((await accrualOf(A)).itemXp).toBe(0);
	});

	test("a class pick only while its class is played, and it alone", async () => {
		const { now, sim } = await start();
		const player = await playerOf(A);
		const shared = await wornTrail({ level: 5 });
		const medic = await wornTrail({ level: 5 }, loadoutLayer(0, MEDIC));
		const spy = await wornTrail({ level: 5 }, loadoutLayer(0, SPY));
		await changePreset(player, 0, { perClass: true });
		const between = now - 240;
		await report(
			sim,
			{ "playtime:active:none:medic": 300, "playtime:red": 300 },
			{ from: now - 540, to: between }
		);
		expect((await progressOf(medic)).xp).toBe(300);
		expect((await progressOf(spy)).xp).toBeUndefined();
		expect((await progressOf(shared)).xp).toBeUndefined();
		// Scout has no pick of its own here.
		await report(
			sim,
			{
				"playtime:active:none:scout": 240,
				"playtime:red": 240,
				"xp:kill": 60_000,
			},
			{ from: between, to: now }
		);
		expect((await progressOf(shared)).xp).toBe(240 + 2 * ITEM_XP_PER_KILL);
		expect((await progressOf(medic)).xp).toBe(300);
		expect((await progressOf(spy)).xp).toBeUndefined();
	});

	test("what a preset shuffled by itself, not the pick under it", async () => {
		const { now, sim } = await start();
		const player = await playerOf(A);
		const pick = await wornTrail({ level: 5 });
		const rolled = await copyOf({ level: 5 });
		await changePreset(player, 0, { shuffle: { from: "owned", when: "map" } });
		await GameLoadoutRollModel.create({
			inventoryId: rolled,
			slot: rollSlotId(0, loadoutSlotKeyOf(TRAIL_SLOT) ?? ""),
			steamId: A,
			userId: player.userId,
		});
		await report(sim, { "playtime:red": 540 }, { from: now - 540, to: now });
		expect((await progressOf(rolled)).xp).toBe(540);
		expect((await progressOf(pick)).xp).toBeUndefined();
	});

	test("the preset tied to the server, not the current one", async () => {
		const { now, sim } = await start();
		const current = await wornTrail({ level: 5 });
		const here = await wornTrail({ level: 5 }, OTHER_PRESET);
		const link = { at: new Date(), preset: OTHER_PRESET };
		await ProfileModel.updateOne(
			{ steamId: A },
			{ $set: { [`serverPresets.${sim.serverId}`]: link } }
		);
		await report(sim, { "playtime:red": 540 }, { from: now - 540, to: now });
		expect((await progressOf(here)).xp).toBe(540);
		expect((await progressOf(current)).xp).toBeUndefined();
	});

	test("the copy a random slot rolled, while it is a favourite", async () => {
		const { now, sim } = await start();
		const player = await playerOf(A);
		const id = await copyOf({ level: 5 });
		await InventoryItemModel.updateOne(
			{ _id: id },
			{ $set: { favourite: true } }
		);
		await LoadoutSlotModel.create({
			itemId: null,
			preset: 0,
			slot: TRAIL_SLOT,
			steamId: A,
			userId: player.userId,
		});
		const slot = rollSlotId(0, loadoutSlotKeyOf(TRAIL_SLOT) ?? "");
		await GameLoadoutRollModel.create({
			inventoryId: id,
			slot,
			steamId: A,
			userId: player.userId,
		});
		await report(sim, { "playtime:red": 540 }, { from: now - 540, to: now });
		expect((await progressOf(id)).xp).toBe(540);
	});

	test("a copy on hold keeps its hold", async () => {
		const { now, sim } = await start();
		const id = await wornTrail({ level: 5 });
		const heldUntil = new Date(Date.now() + 3_600_000);
		await InventoryItemModel.updateOne({ _id: id }, { $set: { heldUntil } });
		await report(sim, { "playtime:red": 540 }, { from: now - 540, to: now });
		const row = await InventoryItemModel.findById(id).lean();
		expect(row?.levelXp).toBe(540);
		expect(row?.heldUntil).toEqual(heldUntil);
	});
});

test("the XP travels with the copy like its level", () => {
	expect(ITEM_COPY_FIELDS).toContain("levelXp");
	expect(BANK_COPY_FIELDS).toContain("levelXp");
});
