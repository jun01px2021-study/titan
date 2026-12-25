// An Unusual emote, AFK sprite or custom taunt (#1727) keeps its effect when it
// changes hands. Runs against the shared test replica set (src/testing/db.ts).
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
	ItemCounterModel,
	ItemHistoryModel,
	mongoose,
	StoreItemModel,
} from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";

import { clearTestDatabase, SERVER_TEST_DB_URL } from "../../testing/db";
import { resetItemCounterCache } from "./item-counter";
import { handOver } from "./item-gateway";
import { grantItems } from "./testing";

const MODELS = [
	StoreItemModel,
	InventoryItemModel,
	ItemCounterModel,
	ItemHistoryModel,
];
const player = (steamId: string) => ({
	steamId,
	userId: new mongoose.Types.ObjectId(),
});
let owner = player("76561198000000001");
let other = player("76561198000000002");

async function give(type: string, fn: string) {
	const item = await StoreItemModel.create({
		function: fn,
		name: `${type} 1`,
		quality: "Common",
		type,
	});
	const [id] = await grantItems(owner, item._id, 1);
	if (!id) {
		throw new Error("grant failed");
	}
	return { inventoryId: String(id) };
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
	resetItemCounterCache();
	owner = player("76561198000000001");
	other = player("76561198000000002");
});

describe("Unusual copies (#1727)", () => {
	for (const [type, effect] of [
		["Emote", 13],
		["AFK Sprite", 13],
		["Mini Hat", 13],
		["Taunt", 3252],
	] as const) {
		test(`a copy of type ${type} keeps its effect in a trade`, async () => {
			const { inventoryId } = await give(type, "Sandvich");
			await InventoryItemModel.updateOne(
				{ _id: inventoryId },
				{ $set: { unusual: effect } }
			);
			await withTransaction(async (session) => {
				await handOver(
					inventoryId,
					owner.userId,
					other,
					{ event: "traded", ref: { id: inventoryId, type: "TradeOffer" } },
					session
				);
			});
			const moved = await InventoryItemModel.findOne({
				userId: other.userId,
			}).lean();
			expect(moved?.unusual).toBe(effect);
		});
	}
});
