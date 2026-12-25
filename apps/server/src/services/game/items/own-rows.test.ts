// The game's backpack shows a named, described or Strange copy (#1358) in a row
// of its own, next to the plain copies of the same item.
//   cd apps/server && bun src/scripts/test-run.ts bun test --isolate src/services/game/items/own-rows.test.ts
import { beforeEach, describe, expect, test } from "bun:test";

import { InventoryItemModel, LoadoutSlotModel, mongoose } from "@hype/db";
import { InventoryPageSchema, InventoryQuery } from "@hype/game-contract";

import {
	currentOwner,
	makeItem,
	setupInventoryDatabase,
} from "../../inventory/inventory.fixtures";
import { inventoryDetail, inventoryPage } from "./reads";

setupInventoryDatabase();

const SLOT = 3;
const at = new Date();

let hat: Awaited<ReturnType<typeof makeItem>>;
/** The copies' ids, oldest first: a plain one is older than every other. */
let ids: { named: string; plain: string; strange: string; text: string };

const userId = () => new mongoose.Types.ObjectId(String(currentOwner().userId));

const give = async (marks: Record<string, unknown> = {}) => {
	const { steamId } = currentOwner();
	const copy = await InventoryItemModel.create({
		itemId: hat._id,
		steamId,
		userId: userId(),
		...marks,
	});
	return String(copy._id);
};

const rows = async () =>
	InventoryPageSchema.parse(
		await inventoryPage(userId(), 0, InventoryQuery.parse({}))
	).items;

const wear = (inventoryId?: string) =>
	LoadoutSlotModel.create({
		itemId: hat._id,
		preset: 0,
		slot: SLOT,
		userId: userId(),
		...(inventoryId ? { inventoryId } : {}),
	});

const wornRows = async () =>
	(await rows()).filter((row) => row.equipped).map((row) => row.inventoryId);

beforeEach(async () => {
	hat = await makeItem({ name: "Party Hat", type: "Trail" });
	const plain = await give();
	const strange = await give({ strange: { at, kills: 1234 } });
	const named = await give({
		customName: { at, text: "Sparky" },
		strange: { at, kills: 3 },
	});
	const text = await give({ customText: { at, text: "It glitters." } });
	await give();
	ids = { named, plain, strange, text };
});

describe("the backpack in game", () => {
	test("a copy with a mark of its own is a row with its name", async () => {
		expect(
			(await rows()).map(({ count, inventoryId, name }) => ({
				count,
				inventoryId,
				name,
			}))
		).toEqual([
			{ count: 2, inventoryId: ids.plain, name: "Party Hat" },
			{
				count: 1,
				inventoryId: ids.strange,
				name: "Face-Melting Party Hat",
			},
			{ count: 1, inventoryId: ids.named, name: '"Sparky"' },
			{ count: 1, inventoryId: ids.text, name: "Party Hat" },
		]);
	});

	test("only the row of the worn copy is marked", async () => {
		await wear(ids.named);
		expect(await wornRows()).toEqual([ids.named]);
		await LoadoutSlotModel.deleteMany({});
		await wear(ids.plain);
		expect(await wornRows()).toEqual([ids.plain]);
	});

	test("a slot that knows only the item wears the copy that gets the kills", async () => {
		await wear();
		expect(await wornRows()).toEqual([ids.strange]);
	});

	test("the detail counts the copies of its row", async () => {
		await wear(ids.strange);
		const detail = (id: string) => inventoryDetail(userId(), 0, id);
		expect(await detail(ids.plain)).toMatchObject({
			count: 2,
			equippedSlots: [],
		});
		const strange = await detail(ids.strange);
		expect(strange).toMatchObject({ count: 1, name: "Face-Melting Party Hat" });
		expect(strange?.equippedSlots).toHaveLength(1);
	});
});
