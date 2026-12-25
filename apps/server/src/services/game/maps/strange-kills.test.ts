// Kills on Strange items (#316): which copy a kill counts on.
//   cd apps/server && bun src/scripts/test-run.ts bun test --isolate src/services/game/maps/strange-kills.test.ts
import {
	afterAll,
	beforeAll,
	beforeEach,
	describe,
	expect,
	test,
} from "bun:test";
import {
	isStrangeableItemType,
	STRANGEABLE_TYPES,
} from "@hype/contracts/strange-tools";
import type { MapKillRow } from "@hype/game-contract";

import {
	clearTestDatabase,
	resetTestDatabase,
	SERVER_TEST_DB_URL,
} from "../../../testing/db";

process.env.DATABASE_URL = SERVER_TEST_DB_URL;
process.env.JOBS_ENABLED = "false";
process.env.GAME_REV_WATCHER = "false";

const { InventoryItemModel, LoadoutSlotModel, mongoose, ProfileModel } =
	await import("@hype/db");
const { withTransaction } = await import("@hype/db/lib/tx");
const { LOADOUT_SLOTS, slotsForType } = await import(
	"../../inventory/loadout-slots"
);
const { countStrangeKills } = await import("./strange-kills");

const ANN = "76561198358100001";
const BOB = "76561198358100002";
const TRAIL_SLOT = 16;

const oid = () => new mongoose.Types.ObjectId();
type Id = ReturnType<typeof oid>;

const at = (steamId: string, team: 2 | 3) => ({
	class: 1,
	steamId,
	team,
	x: 0,
	y: 0,
});

/** `killer` kills `victim`; null is a death without a killer. */
const kill = (killer: string | null, victim: string) =>
	({
		assister: null,
		killer: killer ? at(killer, 2) : null,
		victim: at(victim, 3),
	}) as MapKillRow;

/** A player whose active preset is `loadoutPreset`; their user id. */
async function player(steamId: string, loadoutPreset = 0): Promise<Id> {
	const userId = oid();
	await ProfileModel.create({
		gameSettings: { loadoutPreset },
		name: steamId.slice(-5),
		steamId,
		userId,
	});
	return userId;
}

/** One copy of `itemId`, Strange unless `kills` is null; its id. */
async function give(
	userId: Id,
	itemId: Id,
	kills: number | null = 0
): Promise<Id> {
	const row = await InventoryItemModel.create({
		itemId,
		userId,
		...(kills === null ? {} : { strange: { at: new Date(), kills } }),
	});
	return row._id;
}

const equip = (
	userId: Id,
	itemId: Id,
	inventoryId?: Id,
	{ preset = 0, slot = TRAIL_SLOT } = {}
) => LoadoutSlotModel.create({ inventoryId, itemId, preset, slot, userId });

const count = (rows: MapKillRow[], server?: { _id: Id }) =>
	withTransaction((session) => countStrangeKills(rows, session, server));

const killsOf = async (id: Id) =>
	(await InventoryItemModel.findById(id).lean())?.strange?.kills ?? null;

beforeAll(async () => {
	await mongoose.connect(SERVER_TEST_DB_URL);
	await resetTestDatabase();
}, 60_000);
beforeEach(async () => {
	await clearTestDatabase();
});
afterAll(async () => {
	await clearTestDatabase();
	await mongoose.disconnect();
}, 60_000);

describe("kills on Strange items", () => {
	test("count for the killer's equipped copy, not for the victim or a suicide", async () => {
		const [ann, bob] = [await player(ANN), await player(BOB)];
		const trail = oid();
		const anns = await give(ann, trail, 5);
		const bobs = await give(bob, trail, 5);
		await equip(ann, trail, anns);
		await equip(bob, trail, bobs);
		expect(
			await count([
				kill(ANN, BOB),
				kill(ANN, BOB),
				kill(ANN, ANN),
				kill(null, BOB),
			])
		).toBe(1);
		expect(await killsOf(anns)).toBe(7);
		expect(await killsOf(bobs)).toBe(5);
	});

	test("are noted with the kills of the batch and the new count (#1358)", async () => {
		const [ann, bob] = [await player(ANN), await player(BOB)];
		const trail = oid();
		const anns = await give(ann, trail, 5);
		await equip(ann, trail, anns);
		await equip(bob, trail, await give(bob, trail, 5));
		const noted: unknown[] = [];
		await withTransaction((session) =>
			countStrangeKills(
				[kill(ANN, BOB), kill(ANN, BOB)],
				session,
				undefined,
				(items) => {
					noted.push(...items);
				}
			)
		);
		expect(noted).toEqual([{ itemId: String(trail), kills: 2, total: 7 }]);
		expect(await killsOf(anns)).toBe(7);
	});

	test("count in the preset tied to that server (#169)", async () => {
		const ann = await player(ANN);
		const here = { _id: oid() };
		await ProfileModel.updateOne(
			{ userId: ann },
			{
				$set: {
					[`serverPresets.${here._id}`]: { at: new Date(), preset: 2 },
				},
			}
		);
		const [trail, badge] = [oid(), oid()];
		const tied = await give(ann, trail);
		const current = await give(ann, badge);
		await equip(ann, trail, tied, { preset: 2 });
		await equip(ann, badge, current, { preset: 0, slot: 10 });
		await count([kill(ANN, BOB)], here);
		expect([await killsOf(tied), await killsOf(current)]).toEqual([1, 0]);
		await count([kill(ANN, BOB)], { _id: oid() });
		expect([await killsOf(tied), await killsOf(current)]).toEqual([1, 1]);
	});

	test("count only in the active preset", async () => {
		const ann = await player(ANN, 1);
		const [trail, badge] = [oid(), oid()];
		const worn = await give(ann, trail);
		const other = await give(ann, badge);
		await equip(ann, trail, worn, { preset: 1 });
		await equip(ann, badge, other, { preset: 0, slot: 10 });
		await count([kill(ANN, BOB)]);
		expect(await killsOf(worn)).toBe(1);
		expect(await killsOf(other)).toBe(0);
	});

	test("count once for a copy in two slots, and for no other copy", async () => {
		const ann = await player(ANN);
		const tag = oid();
		const picked = await give(ann, tag);
		const spare = await give(ann, tag);
		await equip(ann, tag, picked, { slot: 44 });
		await equip(ann, tag, picked, { slot: 45 });
		expect(await count([kill(ANN, BOB)])).toBe(1);
		expect(await killsOf(picked)).toBe(1);
		expect(await killsOf(spare)).toBe(0);
	});

	test("do not count when the copy that is worn is not the Strange one", async () => {
		const ann = await player(ANN);
		const trail = oid();
		const plain = await give(ann, trail, null);
		const strange = await give(ann, trail);
		await equip(ann, trail, plain);
		expect(await count([kill(ANN, BOB)])).toBe(0);
		expect(await killsOf(strange)).toBe(0);
		expect(await killsOf(plain)).toBeNull();
	});

	test("count on the Strange copy when the slot knows only the item", async () => {
		const ann = await player(ANN);
		const trail = oid();
		const strange = await give(ann, trail);
		await equip(ann, trail);
		await count([kill(ANN, BOB)]);
		expect(await killsOf(strange)).toBe(1);
	});

	test("every type that can be Strange has a loadout slot", () => {
		for (const type of STRANGEABLE_TYPES) {
			expect([type, slotsForType(type).length > 0]).toEqual([type, true]);
		}
	});

	test("everything with a loadout slot can be Strange, except consumables", () => {
		for (const { category } of LOADOUT_SLOTS) {
			expect([category, isStrangeableItemType(category)]).toEqual([
				category,
				category !== "Consumable",
			]);
		}
	});
});
