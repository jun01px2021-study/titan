// Item level backfill (#851): copies older than item levels get one roll in
// their definition's range; copies with a level, and definitions without a
// range, are never touched; a second run changes nothing; a dry run writes
// nothing; the backup undoes it. Copies coming back from a listing without a
// level get theirs on the way (missingLevels).
import {
	afterAll,
	beforeAll,
	beforeEach,
	describe,
	expect,
	test,
} from "bun:test";

import {
	BankItemModel,
	InventoryItemModel,
	LoadoutSlotModel,
	MarketListingModel,
	mongoose,
	ProfileModel,
	StoreItemModel,
} from "@hype/db";
import { clearTestDatabase, SERVER_TEST_DB_URL } from "../../testing/db";
import { createListing, removeListing } from "../market/listings";
import {
	backfillItemLevels,
	type LevelFill,
	levelBackfillLine,
	levelRanges,
	planLevelFills,
	revertItemLevels,
	unlevelledDefinitions,
} from "./level-backfill";
import { missingLevels } from "./levels";
import { grantItems } from "./testing";

const oid = () => new mongoose.Types.ObjectId();

describe("level backfill plan (no database)", () => {
	const ranged = oid();
	const fixed = oid();
	const none = oid();
	const ranges = levelRanges([
		{ _id: ranged, maxLevel: 20, minLevel: 10 },
		{ _id: fixed, maxLevel: 0, minLevel: 7 },
		{ _id: none, maxLevel: 0, minLevel: 0 },
	]);

	test("only definitions with a range are levelled", () => {
		expect([...ranges.keys()].sort()).toEqual(
			[String(ranged), String(fixed)].sort()
		);
	});

	test("rolls inside the range for copies without a level only", () => {
		const rows = [
			{ _id: "a", itemId: ranged },
			{ _id: "b", itemId: ranged, level: null },
			{ _id: "c", itemId: ranged, level: 0 },
			{ _id: "d", itemId: ranged, level: 15 },
			{ _id: "e", itemId: fixed },
			{ _id: "f", itemId: none },
			{ _id: "g", itemId: oid() },
		];
		const fills = planLevelFills(rows, ranges, "inventory");
		expect(fills.map((f) => f.id)).toEqual(["a", "b", "c", "e"]);
		for (const f of fills.slice(0, 3)) {
			expect(f.level).toBeGreaterThanOrEqual(10);
			expect(f.level).toBeLessThanOrEqual(20);
			expect(f.target).toBe("inventory");
		}
		expect(fills[3]?.level).toBe(7);
	});

	test("each copy gets its own roll", () => {
		const rows = Array.from({ length: 40 }, (_, i) => ({
			_id: String(i),
			itemId: ranged,
		}));
		const levels = planLevelFills(rows, ranges, "held").map((f) => f.level);
		expect(new Set(levels).size).toBeGreaterThan(1);
	});

	test("unlevelled definitions with copies, most held first", () => {
		const defs = [
			{ _id: ranged, maxLevel: 20, minLevel: 10, name: "R", type: "Trail" },
			{ _id: none, name: "Hat", type: "Cosmetic" },
			{ _id: fixed, name: "Fixed", type: "Tag", minLevel: 7 },
			{ _id: "x", name: "Unheld", type: "Cosmetic" },
			{ _id: "y", name: "Badge", type: "Badge" },
		];
		const copies = new Map([
			[String(ranged), 9],
			[String(none), 2],
			["y", 5],
		]);
		expect(unlevelledDefinitions(defs, copies)).toEqual([
			{ copies: 5, id: "y", name: "Badge", type: "Badge" },
			{ copies: 2, id: String(none), name: "Hat", type: "Cosmetic" },
		]);
	});

	test("one summary line per run", () => {
		const report = {
			definitions: { withRange: 3, withoutRange: 2 },
			levelled: { held: 0, inventory: 0, listed: 0 },
			missing: { held: 1, inventory: 12, listed: 0 },
			unlevelled: {
				copies: 7,
				definitions: 1,
				top: [{ copies: 7, id: "y", name: "Badge", type: "Badge" }],
			},
			write: false,
		};
		const dry = levelBackfillLine(report);
		expect(dry).not.toContain("\n");
		expect(dry).toBe(
			"item level backfill (dry run): missing inventory 12, held 1, listed 0; nothing written; 3 definitions with a range, 2 without; 7 copies of 1 held definitions without a range keep no level (Badge 7)"
		);
		const wrote = levelBackfillLine({
			...report,
			levelled: { held: 1, inventory: 12, listed: 0 },
			unlevelled: { copies: 0, definitions: 0, top: [] },
			write: true,
		});
		expect(wrote).toBe(
			"item level backfill: missing inventory 12, held 1, listed 0; levelled inventory 12, held 1, listed 0; 3 definitions with a range, 2 without"
		);
	});
});

const MODELS = [
	StoreItemModel,
	InventoryItemModel,
	BankItemModel,
	MarketListingModel,
	ProfileModel,
	LoadoutSlotModel,
];
const userId = oid();
let seq = 0;

async function makeItem(fields: Record<string, unknown>) {
	seq += 1;
	return await StoreItemModel.create({
		name: `Backfill Item ${seq}`,
		quality: "Common",
		type: "Trail",
		...fields,
	});
}

/** An old copy as the legacy import left it: no level (raw insert, no gateway). */
async function oldCopy(itemId: unknown, extra: Record<string, unknown> = {}) {
	const _id = oid();
	const at = new Date("2025-01-01T00:00:00Z");
	await InventoryItemModel.collection.insertOne({
		_id,
		createdAt: at,
		favourite: false,
		itemId,
		quantity: 1,
		updatedAt: at,
		userId,
		...extra,
	});
	return _id;
}

beforeAll(async () => {
	await mongoose.connect(SERVER_TEST_DB_URL);
	await Promise.all(
		MODELS.map((m) => m.createCollection().then(() => m.syncIndexes()))
	);
}, 60_000);

afterAll(async () => {
	await clearTestDatabase();
	await mongoose.disconnect();
}, 60_000);

beforeEach(async () => {
	await Promise.all(MODELS.map((m) => m.collection.deleteMany({})));
});

describe("backfillItemLevels", () => {
	test("dry run counts and writes nothing", async () => {
		const item = await makeItem({ maxLevel: 50, minLevel: 1 });
		const plain = await makeItem({});
		await oldCopy(item._id);
		await oldCopy(item._id);
		await oldCopy(plain._id);
		const report = await backfillItemLevels({ write: false });
		expect(report.missing).toEqual({ held: 0, inventory: 2, listed: 0 });
		expect(report.levelled.inventory).toBe(0);
		expect(report.unlevelled.copies).toBe(1);
		expect(report.unlevelled.top[0]?.id).toBe(String(plain._id));
		expect(await InventoryItemModel.countDocuments({ level: 1 })).toBe(0);
		expect(
			await InventoryItemModel.countDocuments({ level: { $exists: true } })
		).toBe(0);
	});

	test("levels old copies everywhere, once, keeping everything else", async () => {
		const item = await makeItem({ maxLevel: 20, minLevel: 10 });
		const plain = await makeItem({});
		const old = await oldCopy(item._id);
		const nulled = await oldCopy(item._id, { level: null });
		const kept = await oldCopy(item._id, { level: 99 });
		const unranged = await oldCopy(plain._id);
		const held = await BankItemModel.create({
			itemId: item._id,
			locked: true,
			userId,
		});
		const closed = await BankItemModel.create({
			deleted: true,
			itemId: item._id,
			userId,
		});
		const listing = await MarketListingModel.create({
			itemId: item._id,
			price: 100,
			sellerId: userId,
			snapshot: { quantity: 1, serial: 7 },
			status: "active",
		});
		const backup: LevelFill[] = [];
		const report = await backfillItemLevels({
			batchSize: 1,
			onFill: (fills) => {
				backup.push(...fills);
			},
			write: true,
		});
		expect(report.levelled).toEqual({ held: 1, inventory: 2, listed: 1 });
		expect(backup).toHaveLength(4);

		const rows = await Promise.all(
			[old, nulled].map((id) => InventoryItemModel.findById(id).lean())
		);
		for (const row of rows) {
			expect(row?.level).toBeGreaterThanOrEqual(10);
			expect(row?.level).toBeLessThanOrEqual(20);
			// Not an edit of the copy.
			expect(row?.updatedAt?.toISOString()).toBe("2025-01-01T00:00:00.000Z");
		}
		expect((await InventoryItemModel.findById(kept).lean())?.level).toBe(99);
		const bare = await InventoryItemModel.findById(unranged).lean();
		expect(bare && "level" in bare).toBe(false);
		expect(
			(await BankItemModel.findById(held._id).lean())?.level
		).toBeGreaterThanOrEqual(10);
		expect((await BankItemModel.findById(closed._id).lean())?.level).toBe(
			undefined
		);
		const snap = (await MarketListingModel.findById(listing._id).lean())
			?.snapshot as { level?: number; serial?: number };
		expect(snap.level).toBeGreaterThanOrEqual(10);
		expect(snap.serial).toBe(7);

		// A second run finds nothing and rerolls nothing.
		const before = await InventoryItemModel.findById(old).lean();
		const again = await backfillItemLevels({ write: true });
		expect(again.missing).toEqual({ held: 0, inventory: 0, listed: 0 });
		expect(again.levelled).toEqual({ held: 0, inventory: 0, listed: 0 });
		expect((await InventoryItemModel.findById(old).lean())?.level).toBe(
			before?.level
		);

		// The backup undoes exactly what the run set.
		const reverted = await revertItemLevels(backup);
		expect(reverted).toEqual({ held: 1, inventory: 2, listed: 1 });
		expect((await InventoryItemModel.findById(kept).lean())?.level).toBe(99);
		expect((await backfillItemLevels({ write: false })).missing.inventory).toBe(
			2
		);
	});

	test("a listing without a snapshot is skipped, not an error", async () => {
		const item = await makeItem({ maxLevel: 5, minLevel: 5 });
		await MarketListingModel.collection.insertOne({
			itemId: item._id,
			price: 100,
			sellerId: userId,
			status: "active",
		});
		const report = await backfillItemLevels({ write: true });
		expect(report.missing.listed).toBe(0);
	});
});

describe("missingLevels (copies coming back into an inventory)", () => {
	test("rolls only for copies without a level of a ranged definition", async () => {
		const item = await makeItem({ maxLevel: 30, minLevel: 30 });
		const plain = await makeItem({});
		const levels = await missingLevels([
			{ itemId: item._id },
			{ itemId: item._id, level: 12 },
			{ itemId: plain._id, level: null },
		]);
		expect(levels).toEqual([30, undefined, undefined]);
	});

	test("a copy listed before item levels comes back with a level", async () => {
		const owner = { steamId: "76561197960265731", userId };
		await ProfileModel.create(owner);
		const item = await makeItem({ maxLevel: 40, minLevel: 35, price: 1000 });
		const [id] = await grantItems(owner, item._id);
		const actor = { name: "Seller", ...owner };
		const listing = await createListing(actor, String(id), 1000);
		// As if it was listed before item levels.
		await MarketListingModel.collection.updateOne(
			{ _id: new mongoose.Types.ObjectId(listing.id) },
			{ $unset: { "snapshot.level": 1 } }
		);
		await removeListing(actor, listing.id);
		const back = await InventoryItemModel.findOne({
			itemId: item._id,
			userId,
		}).lean();
		expect(back?.level).toBeGreaterThanOrEqual(35);
		expect(back?.level).toBeLessThanOrEqual(40);
	});

	test("no read when every copy has a level", async () => {
		const levels = await missingLevels([{ itemId: oid(), level: 4 }]);
		expect(levels).toEqual([undefined]);
	});
});
