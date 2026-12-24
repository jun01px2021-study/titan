// Shiny copies (#313): the odds with a fixed roll, which copies roll at all,
// and that the mark stays with its copy, in a stack of its own.
//   cd apps/server && bun src/scripts/test-run.ts bun test --isolate src/services/inventory/shiny.test.ts
import { afterEach, beforeEach, describe, expect, test } from "bun:test";

import { ITEM_ORIGINS } from "@hype/contracts/item-history";
import {
	BANK_COPY_FIELDS,
	InventoryItemModel,
	ITEM_COPY_FIELDS,
	mongoose,
} from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";

import {
	currentOwner,
	makeItem,
	setupInventoryDatabase,
} from "./inventory.fixtures";
import { handOver } from "./item-gateway";
import type { ItemCause } from "./item-history";
import { type Owner, setFavouriteForItem } from "./items";
import { type ListInventoryInput, listInventory } from "./queries";
import { rollShiny, setShinyRollForTests } from "./shiny";
import { grantItems } from "./testing";
import { fitsShiny, stackKey } from "./unusual-stacks";

setupInventoryDatabase();

const TRAIL = "Trail";
type Origin = ItemCause["origin"];

let owner: Owner;
let trail: Awaited<ReturnType<typeof makeItem>>;

beforeEach(async () => {
	owner = currentOwner();
	trail = await makeItem({ price: 100, type: TRAIL });
});

afterEach(() => setShinyRollForTests(null));

/** Every roll gives this number. */
const always = (roll: number) => setShinyRollForTests(() => roll);

const grant = async (
	origin: Origin,
	{
		item = trail,
		quantity = 1,
	}: { item?: typeof trail; quantity?: number } = {}
) => {
	const ids = await grantItems(owner, item._id, quantity, undefined, {
		cause: { origin },
	});
	return ids.map(String);
};

const marks = async (ids: string[]) =>
	Promise.all(
		ids.map(
			async (id) =>
				(await InventoryItemModel.findById(id).lean())?.shiny ?? null
		)
	);

const list = (input: Partial<ListInventoryInput> = {}) =>
	listInventory(
		owner.userId,
		{ limit: 50, mode: "group", order: 1, page: 1, ...input },
		{ id: String(owner.userId) }
	);

describe("the roll", () => {
	test("is 1 in 500: one number of the 500 is Shiny", () => {
		let hits = 0;
		for (let roll = 0; roll < 500; roll += 1) {
			setShinyRollForTests((min, max) => {
				expect([min, max]).toEqual([0, 500]);
				return roll;
			});
			hits += rollShiny(TRAIL, { origin: "chest" }) ? 1 : 0;
		}
		expect(hits).toBe(1);
	});

	test("is asked once for each copy of a drop or a chest", async () => {
		const rolls = [3, 0, 499];
		setShinyRollForTests(() => rolls.shift() ?? 1);
		expect(await marks(await grant("drop", { quantity: 3 }))).toEqual([
			null,
			true,
			null,
		]);
		expect(rolls).toHaveLength(0);
	});

	test("only a drop, a chest and event loot roll", async () => {
		always(0);
		const shiny = ITEM_ORIGINS.filter((origin) => rollShiny(TRAIL, { origin }));
		expect(shiny.sort()).toEqual(["chest", "drop", "event"]);
		for (const origin of [
			"shop",
			"craft",
			"gift",
			"reward",
			"staff",
		] as const) {
			// biome-ignore lint/performance/noAwaitInLoops: one player's grants run one after another
			expect(await marks(await grant(origin))).toEqual([null]);
		}
	});

	test("never makes something that stacks or is used up Shiny", async () => {
		always(0);
		const food = await makeItem({ type: "Pet Food" });
		expect(await marks(await grant("drop", { item: food }))).toEqual([null]);
	});
});

describe("the mark", () => {
	test("is part of what a copy takes along, in a bank too", () => {
		expect(ITEM_COPY_FIELDS).toContain("shiny");
		expect(BANK_COPY_FIELDS).toContain("shiny");
	});

	test("goes to the new owner in a trade, and to nobody else", async () => {
		always(0);
		const [shiny] = await grant("drop");
		always(1);
		const [plain] = await grant("drop");
		const other = new mongoose.Types.ObjectId();
		await withTransaction((session) =>
			handOver(
				String(shiny),
				owner.userId,
				{ userId: other },
				{
					event: "traded",
					ref: { id: new mongoose.Types.ObjectId(), type: "TradeOffer" },
				},
				session
			)
		);
		const rows = await InventoryItemModel.find({}).lean();
		expect(
			rows
				.map((row) => [String(row._id), String(row.userId), row.shiny ?? null])
				.sort()
		).toEqual(
			[
				[String(shiny), String(other), true],
				[String(plain), String(owner.userId), null],
			].sort()
		);
	});
});

describe("the grouped inventory", () => {
	test("Shiny copies are a row of their own, with a filter", async () => {
		always(0);
		const [shiny] = await grant("drop");
		always(1);
		await grant("drop", { quantity: 2 });
		const all = await list();
		expect(
			all.items.map(({ count, shiny: mark }) => [count, Boolean(mark)]).sort()
		).toEqual([
			[1, true],
			[2, false],
		]);
		expect((await list({ shiny: "only" })).items.map(({ id }) => id)).toEqual([
			String(shiny),
		]);
		const plain = await list({ shiny: "none" });
		expect(plain.items.map(({ count }) => count)).toEqual([2]);
	});

	test("what is done to the plain row leaves the Shiny copy alone", async () => {
		always(0);
		const [shiny] = await grant("drop");
		always(1);
		await grant("drop", { quantity: 2 });
		await setFavouriteForItem(owner, trail._id, true, null, false);
		const loved = await InventoryItemModel.find({ favourite: true }).lean();
		expect(loved).toHaveLength(2);
		expect(loved.map((row) => String(row._id))).not.toContain(String(shiny));
	});

	test("the key and the filter keep the two apart", () => {
		expect(stackKey("a", null, true)).not.toBe(stackKey("a", null));
		expect(stackKey("a", 13, true)).not.toBe(stackKey("a", 13));
		expect(fitsShiny(true, "only")).toBe(true);
		expect(fitsShiny(undefined, "only")).toBe(false);
		expect(fitsShiny(true, "none")).toBe(false);
		expect(fitsShiny(true, undefined)).toBe(true);
	});
});
