// The chance that a consumable fails (#310): never at 0, always at 100, one
// roll per use however often its event arrives, the unit spent and never
// refunded, and nothing outside the list of in-game effects ever fails.
import {
	beforeAll,
	beforeEach,
	describe,
	expect,
	setDefaultTimeout,
	test,
} from "bun:test";

import {
	FAIL_CHANCE_FUNCTIONS,
	failChanceOf,
} from "@hype/contracts/item-fail-chance";
import { StoreItemModel } from "@hype/db";
import {
	CONSUMABLE_FUNCTIONS,
	type InventorySection,
	SERVER_SIDE_CONSUMABLES,
	type StoreConsumeResult,
} from "@hype/game-contract";

import type { App } from "../../../app";
import { setupGameTests } from "../testing/setup";
import { createSimServer, type SimServer } from "../testing/sim";
import { rollFizzle } from "./fizzle";
import {
	A,
	BASKET,
	CONSUMABLE,
	give,
	type ItemId,
	join,
	only,
	owned,
	resetStore,
	STORE_MODELS,
	seedCatalog,
} from "./test-kit";

const ROLLS = 300;

const nuke = (failChance: number) => ({
	failChance,
	function: "Item_Nuke",
	type: "Consumable",
});

/** How many of `ROLLS` uses fail. */
const fails = (item: Parameters<typeof rollFizzle>[0], shown?: number) =>
	Array.from({ length: ROLLS }, () => rollFizzle(item, shown)).filter(Boolean)
		.length;

describe("rollFizzle", () => {
	test("0 never fails, 100 always fails", () => {
		expect(fails(nuke(0), 100)).toBe(0);
		expect(fails(nuke(100), 100)).toBe(ROLLS);
	});

	test("never uses a higher chance than the player was shown", () => {
		expect(fails(nuke(100))).toBe(0);
		expect(fails(nuke(100), 0)).toBe(0);
	});

	test("a chance in between fails sometimes", () => {
		const count = fails(nuke(50), 50);
		expect(count).toBeGreaterThan(0);
		expect(count).toBeLessThan(ROLLS);
	});

	test("items that are not in the list never fail", () => {
		const listed = new Set<string>(FAIL_CHANCE_FUNCTIONS);
		const others = CONSUMABLE_FUNCTIONS.filter((fn) => !listed.has(fn));
		expect(others.length).toBeGreaterThan(0);
		for (const fn of others) {
			expect(fails({ ...nuke(100), function: fn }, 100)).toBe(0);
		}
	});
});

test("the list holds known consumables, none of them a server reward", () => {
	const known = new Set<string>(CONSUMABLE_FUNCTIONS);
	const rewards = new Set<string>(SERVER_SIDE_CONSUMABLES);
	for (const fn of FAIL_CHANCE_FUNCTIONS) {
		expect(known.has(fn)).toBe(true);
		expect(rewards.has(fn)).toBe(false);
	}
});

let app: App;

// Cold runs build indexes and replica-set transactions; keep each test well clear of 5 s.
setDefaultTimeout(30_000);

beforeAll(async () => {
	app = await setupGameTests([...STORE_MODELS]);
}, 120_000);

beforeEach(resetStore);

const setChance = (itemId: ItemId, failChance: number) =>
	StoreItemModel.updateOne({ _id: itemId }, { $set: { failChance } });

/** Queue one use, as the plugin does after it showed `failChance`. */
const use = (sim: SimServer, itemRef: number, failChance?: number) =>
	sim.emit(
		"store.consume",
		A,
		{
			itemRef: String(itemRef),
			slot: 1,
			...(failChance === undefined ? {} : { failChance }),
		},
		{ immediate: true }
	);

async function ready(copies: number, itemRef = CONSUMABLE) {
	const ids = await seedCatalog();
	const sim = await createSimServer(app);
	await join(sim, A);
	const itemId = ids.get(itemRef);
	await give(A, itemId, copies);
	return { itemId, sim };
}

describe("store.consume with a fail chance", () => {
	test("an item staff never touched does not fail", async () => {
		const { sim } = await ready(1);
		const ev = use(sim, CONSUMABLE, 100);
		const { results } = await sim.flush();
		const result = only(results, sim, ev.seq).result as StoreConsumeResult;
		expect(result.fizzled).toBeUndefined();
		expect(result.remaining).toBe(0);
	});

	test("a failed use spends the unit and is never refunded", async () => {
		const { itemId, sim } = await ready(2);
		await setChance(itemId, 100);
		const ev = use(sim, CONSUMABLE, 100);
		const { results } = await sim.flush();
		const result = only(results, sim, ev.seq).result as StoreConsumeResult;
		expect(result.fizzled).toBe(true);
		expect(result.remaining).toBe(1);

		const back = sim.emit("store.consume.undelivered", A, {
			consumeEventId: sim.eventId(ev.seq),
		});
		const refund = await sim.flush();
		expect(only(refund.results, sim, back.seq).code).toBe("NOT_REFUNDABLE");
		expect(await owned(A, itemId)).toBe(1);
	});

	test("a use that is sent again keeps its outcome and spends nothing more", async () => {
		const uses = 10;
		const { itemId, sim } = await ready(uses + 1);
		await setChance(itemId, 50);
		const events = Array.from({ length: uses }, () => use(sim, CONSUMABLE, 50));
		// The answer is lost: the plugin still has the events and sends them again.
		const lost = await sim.flush({ dropResponse: true });
		const first = new Map(
			(lost.responses[0]?.body?.results ?? []).map((r) => [
				r.id,
				(r.result as StoreConsumeResult).fizzled,
			])
		);
		expect(first.size).toBe(uses);
		// A new roll with the chance at 100 would fail every one of them.
		await setChance(itemId, 100);
		const { results } = await sim.flush({ concurrent: 3 });
		for (const { seq } of events) {
			const again = only(results, sim, seq);
			expect(again.status).toBe("duplicate");
			expect((again.result as StoreConsumeResult).fizzled).toBe(
				first.get(sim.eventId(seq))
			);
		}
		expect(await owned(A, itemId)).toBe(1);
	});

	test("a use from a plugin that showed no chance does not fail", async () => {
		const { itemId, sim } = await ready(1);
		await setChance(itemId, 100);
		const ev = use(sim, CONSUMABLE);
		const { results } = await sim.flush();
		const result = only(results, sim, ev.seq).result as StoreConsumeResult;
		expect(result.fizzled).toBeUndefined();
	});

	test("an item that pays out never fails, whatever is stored on it", async () => {
		const { itemId, sim } = await ready(1, BASKET);
		await setChance(itemId, 100);
		const ev = use(sim, BASKET, 100);
		const { results } = await sim.flush();
		const result = only(results, sim, ev.seq).result as StoreConsumeResult;
		expect(result.fizzled).toBeUndefined();
		expect(result.grants.length).toBeGreaterThan(0);
	});
});

test("the inventory section has the chance of an owned item, only when it has one", async () => {
	const { itemId, sim } = await ready(1);
	const read = async () => {
		const { body } = await sim.snapshot(A, { sections: ["inventory"] });
		const sections = body?.sections as { inventory: InventorySection };
		return sections.inventory;
	};
	expect((await read()).failChances).toBeUndefined();
	await setChance(itemId, 5);
	expect(failChanceOf(nuke(5))).toBe(5);
	expect((await read()).failChances).toEqual({ [String(CONSUMABLE)]: 5 });
});
