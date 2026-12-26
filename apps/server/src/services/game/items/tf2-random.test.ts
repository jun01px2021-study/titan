// The random slots of a TF2 loadout (#2285): what the game picks from, and what
// it tells the loadout page.
//
// Run: bun test src/services/game/items/tf2-random.test.ts (test env, see BRIEF)
import { beforeAll, beforeEach, describe, expect, test } from "bun:test";

import { titanTauntDefindex } from "@hype/contracts/taunts";
import type { Loadout } from "@hype/contracts/tf2-creations/loadout";
import type {
	RandomSlot,
	RandomSlotName,
} from "@hype/contracts/tf2-creations/random";
import {
	InventoryItemModel,
	ProfileModel,
	StoreItemModel,
	Tf2ActiveLoadoutModel,
	Tf2CreationModel,
	Tf2RandomWornModel,
} from "@hype/db";
import type { Tf2LoadoutsResponse } from "@hype/game-contract";

import type { App } from "../../../app";
import type { ClassPools } from "../../tf2/catalog/class-pools";
import { Tf2CatalogUnavailable } from "../../tf2/catalog/json-source";
import { presetLoadouts } from "../../tf2/creations/preset-loadouts";
import { clearGameDb, setupGameTests } from "../testing/setup";
import { createSimServer, type SimServer } from "../testing/sim";
import { randomSlots } from "./tf2-random";

const A = "76561198000004325";
const SOLDIER = 3;

type Item = Loadout["Payload"]["items"][number];

const NUMBERS: Partial<Record<RandomSlotName, number[]>> = {
	cosmetic: [54, 98, 378],
	primary: [18, 127, 228],
	taunt: [167],
};
const POOLS: ClassPools = {
	pool: (_class, slot) => Promise.resolve(NUMBERS[slot] ?? []),
};

let app: App;
let sim: SimServer;
let userId: string;

beforeAll(async () => {
	app = await setupGameTests([
		"StoreItem",
		"Tf2ActiveLoadout",
		"Tf2Creation",
		"Tf2RandomWorn",
	]);
}, 120_000);

beforeEach(async () => {
	await clearGameDb();
	await Promise.all([
		Tf2ActiveLoadoutModel.deleteMany({}),
		Tf2CreationModel.deleteMany({}),
		Tf2RandomWornModel.deleteMany({}),
	]);
	sim = await createSimServer(app);
	sim.connect(A);
	await sim.flush();
	const profile = await ProfileModel.findOne({ steamId: A }).lean();
	userId = String(profile?.userId);
});

const ask = (items: Item[], random: RandomSlot[], pools = POOLS) =>
	randomSlots(userId, { items, random, tfClass: "soldier" }, pools);

describe("what a random slot picks from", () => {
	test("everything: the plain items by number, those with a look and the gold ones", async () => {
		const painted: Item = { defindex: 378, paint: 255, slot: "cosmetic" };
		const hat: Item = { defindex: 54, slot: "cosmetic", unusual: 13 };
		const { pools, slots } = await ask(
			[{ defindex: 127, slot: "primary" }, hat],
			[
				{ from: "all", items: [], slot: "primary" },
				{ from: "all", items: [painted], place: 1, slot: "cosmetic" },
				{ from: "all", items: [], place: 3, slot: "cosmetic" },
			]
		);
		expect(pools).toEqual([
			{ defindexes: [18, 127, 228], slot: "primary" },
			{ defindexes: [54, 98, 378], slot: "cosmetic" },
		]);
		expect(slots).toEqual([
			{
				count: 5,
				everything: true,
				items: [
					{ defindex: 127, slot: "primary" },
					{ australium: true, defindex: 18, slot: "primary" },
					{ australium: true, defindex: 228, slot: "primary" },
				],
				normal: 0,
				place: 0,
				slot: "primary",
			},
			{
				count: 3,
				everything: true,
				items: [painted, hat],
				normal: 1,
				place: 1,
				slot: "cosmetic",
			},
			{
				count: 3,
				everything: true,
				items: [],
				normal: -1,
				place: 3,
				slot: "cosmetic",
			},
		]);
	});

	test("their own selection only, and none for an empty one", async () => {
		const items: Item[] = [
			{ defindex: 18, killstreak: 1, slot: "primary" },
			{ defindex: 228, slot: "primary" },
		];
		const { pools, slots } = await ask(
			[{ defindex: 6, slot: "melee" }],
			[
				{ from: "own", items, slot: "primary" },
				{ from: "own", items: [], slot: "melee" },
			]
		);
		expect(pools).toEqual([]);
		expect(slots).toMatchObject([
			{ count: 2, everything: false, items, normal: -1 },
			{ count: 0, everything: false, items: [], normal: 0 },
		]);
	});

	test("a taunt keeps its slot, and the player's Titan taunts are in it", async () => {
		const item = await StoreItemModel.create({
			function: "jacks",
			legacyId: 7612,
			name: "Taunt: Jumping Jacks",
			price: 0,
			quality: "Rare",
			type: "Taunt",
		});
		await InventoryItemModel.create({ itemId: item._id, steamId: A, userId });
		const { slots } = await ask(
			[{ defindex: 167, place: 2, slot: "taunt", unusual: 3001 }],
			[{ from: "all", items: [], place: 2, slot: "taunt" }]
		);
		expect(slots).toEqual([
			{
				count: 2,
				everything: true,
				items: [
					{ defindex: 167, place: 2, slot: "taunt", unusual: 3001 },
					{
						defindex: titanTauntDefindex("jacks") ?? -1,
						place: 2,
						slot: "taunt",
					},
				],
				normal: 0,
				place: 2,
				slot: "taunt",
			},
		]);
	});

	test("without the item data the normal item is left", async () => {
		const { slots } = await ask(
			[{ defindex: 18, slot: "primary" }],
			[{ from: "all", items: [], slot: "primary" }],
			{ pool: () => Promise.reject(new Tf2CatalogUnavailable("gone")) }
		);
		expect(slots).toMatchObject([
			{ count: 1, items: [{ defindex: 18, slot: "primary" }], normal: 0 },
		]);
	});
});

const RANDOM: RandomSlot[] = [
	{
		from: "own",
		items: [
			{ australium: true, defindex: 18, slot: "primary" },
			{ defindex: 228, killstreak: 2, slot: "primary" },
		],
		slot: "primary",
	},
	{
		from: "own",
		items: [{ defindex: 378, paint: 0xb8_38_3b, slot: "cosmetic" }],
		place: 1,
		slot: "cosmetic",
	},
];

/** A worn Soldier loadout with random slots; answers its slug. */
async function wearRandom(): Promise<string> {
	const slug = "RandomGuns";
	await Tf2CreationModel.create({
		kind: "loadout",
		name: "Dice",
		payload: {
			class: "soldier",
			held: "primary",
			items: [{ defindex: 18, slot: "primary" }],
			random: RANDOM,
			schemaVersion: 1,
		},
		slug,
		userId,
		visibility: "private",
	});
	const res = await sim.request("POST", "/tf2-loadout", {
		classType: SOLDIER,
		slug,
		steamId: A,
	});
	expect(res.status).toBe(200);
	return slug;
}

test("the game reads the normal item and the selection with its looks", async () => {
	await wearRandom();
	const res = await sim.request("GET", `/players/${A}/tf2-loadouts`);
	const { loadouts } = (await res.json()) as Tf2LoadoutsResponse;
	expect(loadouts).toMatchObject([
		{
			items: [{ defindex: 18, slot: "primary" }],
			pools: [],
			random: [
				{
					count: 2,
					everything: false,
					items: [
						{ australium: true, defindex: 205, pick: 18, style: 1 },
						{ defindex: 228, killstreak: 2, pick: 228 },
					],
					keptWeapon: false,
					normal: 0,
					place: 0,
					slot: "primary",
				},
				{
					count: 1,
					items: [{ defindex: 378, paint: 0xb8_38_3b, pick: 378 }],
					normal: -1,
					place: 1,
					slot: "cosmetic",
				},
			],
		},
	]);
});

describe("items.loadout.worn", () => {
	const tell = async (slug: string, pick: number, australium = false) => {
		const row = sim.emit("items.loadout.worn", A, {
			classType: SOLDIER,
			items: [
				{ australium, pick, place: 0, slot: "primary" },
				{ australium: false, pick: 378, place: 1, slot: "cosmetic" },
				{ australium: false, pick: 167, place: 4, slot: "taunt" },
			],
			slug,
		});
		const { results } = await sim.flush();
		return results.get(sim.eventId(row.seq));
	};
	const now = async () =>
		(await presetLoadouts(userId, 0)).map((loadout) => loadout.now);

	test("the loadout page shows the last one, on slots that are random", async () => {
		const slug = await wearRandom();
		expect(await now()).toEqual([undefined]);
		expect(await tell(slug, 228)).toMatchObject({
			result: { saved: true },
			status: "applied",
		});
		await tell(slug, 18, true);
		expect(await now()).toEqual([
			[
				{ australium: true, defindex: 18, slot: "primary" },
				{ defindex: 378, place: 1, slot: "cosmetic" },
			],
		]);
		expect(await Tf2RandomWornModel.countDocuments({})).toBe(1);
	});

	test("what another loadout gave is not shown", async () => {
		await wearRandom();
		await tell("OtherOne00", 228);
		expect(await now()).toEqual([undefined]);
	});
});
