// The free Nuke of an armageddon event (#392): one per player and event, on
// the servers of the event only, also when a report is sent more than once.
//
// Run: bun test src/services/events/armageddon.test.ts
import { beforeAll, beforeEach, expect, test } from "bun:test";
import {
	EventModel,
	GameEventNukeModel,
	GamePlaytimeDayModel,
	InventoryItemModel,
	StoreItemModel,
} from "@hype/db";

import type { App } from "../../app";
import { clearGameDb, setupGameTests } from "../game/testing/setup";
import { createSimServer, type SimServer } from "../game/testing/sim";
import { forgetEffects } from "./event-effects-schedule";

const A = "76561198000004341";
const B = "76561198000004342";
const HOUR = 3_600_000;

let app: App;

beforeAll(async () => {
	app = await setupGameTests(["GameEventNuke"]);
}, 120_000);

beforeEach(async () => {
	await clearGameDb();
	forgetEffects();
	await StoreItemModel.insertMany([
		{ function: "Item_DudNuke", name: "Dud Nuke", type: "Consumable" },
		{
			function: "Item_Nuke",
			name: "Nuke",
			quality: "Titanium",
			type: "Consumable",
		},
		{
			function: "Item_Nuke",
			name: "Nuke",
			quality: "Legendary",
			type: "Consumable",
		},
	]);
});

/** An armageddon event, running now unless told otherwise. */
async function armageddon(over: Record<string, unknown> = {}) {
	const now = Date.now();
	const event = await EventModel.create({
		endAt: new Date(now + HOUR),
		startAt: new Date(now - HOUR),
		tags: ["armageddon"],
		title: "Armageddon Night",
		...over,
	});
	forgetEffects();
	return event;
}

async function join(options?: Parameters<typeof createSimServer>[1]) {
	const sim = await createSimServer(app, options);
	sim.connect(A);
	sim.connect(B);
	await sim.flush();
	return sim;
}

/** One playtime report of a player, as the server sends it. */
const play = (sim: SimServer, steamId: string) => {
	sim.counter(steamId, "playtime:red", 8);
	sim.flushCounters(steamId);
};

/** The items a player owns, by name and quality. */
async function items(steamId: string) {
	const rows = await InventoryItemModel.find({ steamId }).lean();
	const defs = await StoreItemModel.find({
		_id: { $in: rows.map((r) => r.itemId) },
	}).lean();
	return rows.map((r) => {
		const def = defs.find((d) => String(d._id) === String(r.itemId));
		return `${def?.quality} ${def?.name}`;
	});
}

test("one Nuke each, however often a server reports", async () => {
	await armageddon();
	const sim = await join();
	play(sim, A);
	play(sim, B);
	await sim.flush({ concurrent: 4 });
	await sim.drain();
	play(sim, A);
	await sim.flush();
	expect(await items(A)).toEqual(["Legendary Nuke"]);
	expect(await items(B)).toEqual(["Legendary Nuke"]);
	expect(await GameEventNukeModel.countDocuments()).toBe(2);
});

test("not again on a second server, again for the next event", async () => {
	await armageddon();
	const sim = await join();
	play(sim, A);
	await sim.flush();
	const other = await join({ address: "203.0.113.77:27015" });
	play(other, A);
	await other.flush();
	expect(await items(A)).toHaveLength(1);
	await armageddon({ title: "Armageddon Again" });
	play(other, A);
	await other.flush();
	expect(await items(A)).toHaveLength(2);
});

test("nothing before, after, without approval or on another server", async () => {
	const now = Date.now();
	await armageddon({ startAt: new Date(now + HOUR / 2) });
	await armageddon({ endAt: new Date(now - HOUR / 2) });
	await armageddon({ pending: true });
	await armageddon({ serverIp: "203.0.113.99:27015" });
	const sim = await join();
	play(sim, A);
	await sim.flush();
	expect(await items(A)).toEqual([]);
});

test("no Nuke in the shop: the playtime counts, and it comes later", async () => {
	await StoreItemModel.updateMany(
		{ function: "Item_Nuke" },
		{ retiredAt: new Date() }
	);
	await armageddon();
	const sim = await join();
	play(sim, A);
	await sim.flush();
	expect(await GamePlaytimeDayModel.countDocuments({ steamId: A })).toBe(1);
	expect(await GameEventNukeModel.countDocuments()).toBe(0);
	await StoreItemModel.updateMany({}, { $unset: { retiredAt: 1 } });
	play(sim, A);
	await sim.flush();
	expect(await items(A)).toEqual(["Legendary Nuke"]);
});
