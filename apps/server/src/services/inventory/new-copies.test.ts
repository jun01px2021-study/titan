// New items (#226): a copy is new to the player it comes to until they look at
// it, only they are told, and a copy that comes back to its own owner is not
// new again.
import {
	afterAll,
	beforeAll,
	beforeEach,
	describe,
	expect,
	test,
} from "bun:test";
import {
	InventoryItemModel,
	mongoose,
	ProfileModel,
	StoreItemModel,
} from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";

import { clearTestDatabase, SERVER_TEST_DB_URL } from "../../testing/db";
import { handOver, moveFromMarket, moveToMarket } from "./item-gateway";
import { markCopiesSeen, newCopyCount } from "./new-copies";
import { inspectItem, listInventory } from "./queries";
import { grantItems } from "./testing";

const owner = {
	steamId: "76561197960265741",
	userId: new mongoose.Types.ObjectId(),
};
const other = {
	steamId: "76561197960265742",
	userId: new mongoose.Types.ObjectId(),
};
const viewerOf = (player: typeof owner) => ({ id: String(player.userId) });
let itemId = new mongoose.Types.ObjectId();

beforeAll(async () => {
	await mongoose.connect(SERVER_TEST_DB_URL);
	await Promise.all(
		[StoreItemModel, InventoryItemModel, ProfileModel].map((m) =>
			m.createCollection().then(() => m.syncIndexes())
		)
	);
	await ProfileModel.create([owner, other]);
	const item = await StoreItemModel.create({
		name: "New Item",
		quality: "Common",
		type: "Trail",
	});
	itemId = item._id;
}, 60_000);

beforeEach(async () => {
	await InventoryItemModel.deleteMany({});
});

afterAll(async () => {
	await clearTestDatabase();
	await mongoose.disconnect();
}, 60_000);

const list = (viewer: { id: string } | null, unseen?: boolean) =>
	listInventory(
		owner.userId,
		{ limit: 20, mode: "inspect", order: 3, page: 1, unseen },
		viewer
	);

describe("new items", () => {
	test("a granted copy is new, and only its owner is told", async () => {
		const [id] = await grantItems(owner, itemId);
		expect(await newCopyCount(owner.userId)).toBe(1);
		expect((await list(viewerOf(owner))).items[0]?.unseen).toBe(true);
		expect((await list(viewerOf(other))).items[0]?.unseen).toBeUndefined();
		expect((await list(null)).items[0]?.unseen).toBeUndefined();
		const inspected = async (viewer: { id: string } | null) =>
			(await inspectItem(String(id), viewer))?.item.unseen;
		expect(await inspected(viewerOf(owner))).toBe(true);
		expect(await inspected(viewerOf(other))).toBeUndefined();
	});

	test("looking at one clears that one; without ids all are cleared", async () => {
		const ids = await grantItems(owner, itemId, 3);
		// Another player cannot clear it.
		expect(await markCopiesSeen(other.userId, ids)).toBe(0);
		expect(await markCopiesSeen(owner.userId, ids.slice(0, 1))).toBe(1);
		expect(await markCopiesSeen(owner.userId, ids.slice(0, 1))).toBe(0);
		expect(await newCopyCount(owner.userId)).toBe(2);
		const fresh = await list(viewerOf(owner), true);
		expect(fresh.total).toBe(2);
		expect(fresh.items.map((row) => row.id)).not.toContain(String(ids[0]));
		expect((await list(viewerOf(owner))).total).toBe(3);
		expect(await markCopiesSeen(owner.userId)).toBe(2);
		expect(await newCopyCount(owner.userId)).toBe(0);
	});

	test("a traded copy is new to the player who gets it", async () => {
		const [id] = await grantItems(owner, itemId);
		await markCopiesSeen(owner.userId);
		await withTransaction(async (session) => {
			await handOver(
				String(id),
				owner.userId,
				other,
				{ event: "traded", ref: { id: String(id), type: "TradeOffer" } },
				session
			);
		});
		expect(await newCopyCount(owner.userId)).toBe(0);
		expect(await newCopyCount(other.userId)).toBe(1);
	});

	test.each([
		["unlisted", owner, 0],
		["sold", other, 1],
	] as const)("a listing that is %s", async (event, to, count) => {
		const [id] = await grantItems(owner, itemId);
		// Still new when it was listed: the snapshot does not carry that.
		const listingId = new mongoose.Types.ObjectId();
		await withTransaction(async (session) => {
			const moved = await moveToMarket(
				{ _id: id, userId: owner.userId },
				{ id: listingId, price: 100 },
				session
			);
			expect(moved?.snapshot).not.toHaveProperty("unseen");
			await moveFromMarket(
				{
					_id: listingId,
					itemId,
					price: 100,
					sellerId: owner.userId,
					snapshot: moved?.snapshot ?? null,
				},
				to,
				event,
				session
			);
		});
		expect(await newCopyCount(to.userId)).toBe(count);
	});
});
