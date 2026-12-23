// What an item's own definition tells about getting it (#1622), and the pure
// parts of the reward, chest and history sources. No database.
import { describe, expect, test } from "bun:test";
import { mongoose, VOTING_TICKET_LEGACY_ITEM_ID } from "@hype/db";
import { STACK_OF_CHESTS_TABLE } from "@hype/game-contract";

import { stackChances } from "./container-ways";
import { HISTORY_FRESH_MS, waysOfHistory } from "./history-ways";
import { itemWays } from "./item-ways";
import { passName } from "./reward-ways";
import type { CatalogDoc } from "./view";
import { statusOf } from "./ways";

const NOW = new Date("2026-12-20T12:00:00Z");

const doc = (over: Partial<CatalogDoc>): CatalogDoc => ({
	_id: new mongoose.Types.ObjectId(),
	name: "Test item",
	quality: "Common",
	type: "Miscellaneous",
	...over,
});

describe("itemWays", () => {
	test("a priced item is in the Shop, at its sale price", () => {
		const item = doc({ price: 500, sale: 0.5 });
		const { ways } = itemWays(item, NOW);
		expect(ways[0]).toMatchObject({
			href: `/shop?item=${String(item._id)}`,
			label: "Shop",
			price: { amount: 250, currency: "credits" },
			source: "shop",
			state: "now",
		});
	});

	test("a retired item was sold once and nothing gives it now", () => {
		const { ways } = itemWays(doc({ price: 500, retiredAt: NOW }), NOW);
		expect(ways.map((way) => way.label)).toContain("Was sold in the Shop");
		expect(statusOf(ways)).toBe("gone");
	});

	test("a retired reward says it was one", () => {
		const ticket = { legacyId: VOTING_TICKET_LEGACY_ITEM_ID };
		expect(statusOf(itemWays(doc(ticket), NOW).ways)).toBe("now");
		const { ways } = itemWays(doc({ ...ticket, retiredAt: NOW }), NOW);
		expect(ways).toHaveLength(1);
		expect(ways[0]).toMatchObject({
			label: "Workshop votes (before it was retired)",
			state: "past",
		});
	});
});

test("a pass is named once as a battle pass", () => {
	expect(passName("Killing Camp")).toBe("Killing Camp Battle Pass");
	expect(passName("The Winter Battle Pass")).toBe("Winter Battle Pass");
});

test("the Stack of Chests' chances add up to 100%", () => {
	const chances = stackChances(STACK_OF_CHESTS_TABLE);
	const total = chances.reduce((sum, row) => sum + row.chance, 0);
	expect(chances).toHaveLength(STACK_OF_CHESTS_TABLE.length);
	expect(total).toBeCloseTo(100, 6);
	expect(chances.every((row) => row.chance > 0)).toBe(true);
});

describe("waysOfHistory", () => {
	const box = doc({ legacyId: 900, name: "Old Chest" });
	const item = doc({});
	const docs = new Map([box, item].map((d) => [String(d._id), d]));
	const row = (origin: "chest" | "drop", last: number) => ({
		_id: { itemId: item._id, origin },
		last: new Date(last),
		sources: origin === "chest" ? [box._id] : [],
	});
	const tell = (origin: "chest" | "drop", last: number) =>
		waysOfHistory([row(origin, last)], docs, NOW).ways.get(String(item._id));

	test("old copies tell how it was given out, and name the chest", () => {
		const old = NOW.getTime() - HISTORY_FRESH_MS - 1;
		expect(tell("drop", old)?.[0]).toMatchObject({
			label: "Was a drop",
			state: "past",
		});
		expect(tell("chest", old)?.[0]).toMatchObject({
			href: "/items/900-old-chest",
			label: "Was in the Old Chest",
			state: "past",
		});
	});

	test("a copy from this month: the source still gives it", () => {
		expect(tell("drop", NOW.getTime() - 1000)?.[0]?.state).toBe("now");
	});
});
