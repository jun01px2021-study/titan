import { describe, expect, test } from "bun:test";
import { limitLeft, resultTradable } from "@hype/contracts/blueprint-rules";
import type { Blueprint, OwnedItem } from "@hype/contracts/blueprints";

import {
	autoFill,
	craftableTimes,
	enoughByHand,
	fillOrder,
	freeableFor,
	needsOf,
} from "./fill";
import { inputPhrase, missingText } from "./labels";
import { ITEMS, SAMPLE_BLUEPRINTS } from "./sample-blueprints";
import { sampleState } from "./sample-state";
import { bp, copies, ids, NOW, own, pickAt, row } from "./test-kit";

describe("Fill for me", () => {
	test("never picks a locked item", () => {
		const inventory = [
			own(ITEMS.cookies, { favourite: true }),
			own(ITEMS.candies, { equipped: true }),
			own(ITEMS.bullets, { listed: true }),
			own(ITEMS.smokeBomb, { inTrade: true }),
			own(ITEMS.entryTicket, { uncraftable: true }),
		];
		expect(fillOrder(inventory)).toEqual([]);
		expect(autoFill(bp("grind-common"), inventory).complete).toBe(false);
	});

	test("takes spare copies before the last copy of an item", () => {
		const single = own(ITEMS.bullets);
		const dupes = copies(ITEMS.cookies, 3);
		const { picks } = autoFill(bp("grind-common"), [single, ...dupes]);
		const picked = Object.values(picks);
		expect(picked.every((item) => item.itemId === ITEMS.cookies.itemId)).toBe(
			true
		);
		// One cookie stays behind: the oldest.
		expect(ids(picked)).not.toContain(dupes[2]?.id);
	});

	test("a Shiny copy goes after every plain one (#313)", () => {
		const shiny = own(ITEMS.cookies, { shiny: true });
		const plain = own(ITEMS.cookies);
		expect(ids(fillOrder([shiny, plain]))).toEqual([plain.id, shiny.id]);
		// With enough plain copies it is not used at all.
		const recipe = bp("grind-common");
		const stock = [shiny, ...copies(ITEMS.cookies, 60)];
		const used = Object.values(autoFill(recipe, stock).picks);
		expect(used.map((item) => item.id)).not.toContain(shiny.id);
	});

	test("a favourite copy counts as the copy you keep", () => {
		const fav = own(ITEMS.bullets, { favourite: true });
		const spare = own(ITEMS.bullets);
		const lone = own(ITEMS.candies);
		const order = fillOrder([lone, fav, spare]);
		expect(order[0]?.id).toBe(spare.id);
	});

	test("takes the lowest quality first", () => {
		const anyTrail: Blueprint = {
			...bp("grind-common"),
			inputs: [{ count: 1, id: "in", match: { type: "Trail" } }],
		};
		const inventory = [
			...copies(ITEMS.dna, 2),
			...copies(ITEMS.blade, 2),
			...copies(ITEMS.donuts, 2),
		];
		expect(pickAt(autoFill(anyTrail, inventory).picks, "in:0")?.name).toBe(
			ITEMS.donuts.name
		);
	});

	test("takes an untradable item only when nothing else fits", () => {
		const bound = own(ITEMS.cookies, { tradable: false });
		const free = [own(ITEMS.candies), own(ITEMS.bullets)];
		const clean = autoFill(bp("grind-common"), [bound, ...free]).picks;
		expect(resultTradable(Object.values(clean))).toBe(true);
		const forced = autoFill(bp("grind-common"), [bound, free[0] as OwnedItem]);
		expect(forced.complete).toBe(true);
		expect(resultTradable(Object.values(forced.picks))).toBe(false);
	});

	test("a 'same item' row takes copies of one item", () => {
		const inventory = [
			...copies(ITEMS.cookies, 2),
			...copies(ITEMS.candies, 3),
			own(ITEMS.bullets),
		];
		const { complete, picks } = autoFill(bp("combine-duplicates"), inventory);
		expect(complete).toBe(true);
		expect(new Set(Object.values(picks).map((item) => item.itemId))).toEqual(
			new Set([ITEMS.candies.itemId])
		);
		expect(
			autoFill(bp("combine-duplicates"), inventory.slice(0, 4)).complete
		).toBe(false);
	});

	test("keeps valid hand picks and fills the rest", () => {
		const blade = own(ITEMS.blade);
		const inventory = [
			...copies(ITEMS.blueLightning, 5),
			blade,
			own(ITEMS.refined),
		];
		const { complete, picks } = autoFill(bp("combine-rare"), inventory, {
			"in:2": blade,
		});
		expect(complete).toBe(true);
		expect(pickAt(picks, "in:2")?.id).toBe(blade.id);
		expect(new Set(ids(Object.values(picks))).size).toBe(6);
	});

	test("drops a hand pick that is gone or locked now", () => {
		const sold = own(ITEMS.blade);
		const kept = own(ITEMS.crown);
		const inventory = [
			...copies(ITEMS.blueLightning, 5),
			{ ...kept, favourite: true },
			own(ITEMS.refined),
		];
		const { picks } = autoFill(bp("combine-rare"), inventory, {
			"in:0": sold,
			"in:1": kept,
		});
		const picked = ids(Object.values(picks));
		expect(picked).not.toContain(sold.id);
		expect(picked).not.toContain(kept.id);
	});
});

describe("custom weapons", () => {
	const weapon = (percent: number, flags: Partial<OwnedItem> = {}) =>
		own(ITEMS.blade, {
			single: true,
			wear: { left: percent * 4, max: 400, name: "Field-Tested", percent },
			...flags,
		});
	const three: Blueprint = {
		...bp("grind-common"),
		inputs: [{ count: 3, id: "in", match: { type: ITEMS.blade.type } }],
	};

	test("the most worn go first, the last copy too", () => {
		const [fresh, worn, used] = [weapon(100), weapon(12), weapon(55)];
		expect(ids(fillOrder([fresh, worn, used]))).toEqual(
			ids([worn, used, fresh])
		);
	});

	test("a rarer weapon stays, however worn it is", () => {
		const epic = own(ITEMS.dna, {
			single: true,
			wear: { left: 4, max: 400, name: "Battle Scarred", percent: 1 },
		});
		expect(fillOrder([epic, weapon(100)])[1]?.id).toBe(epic.id);
	});

	test("Fill for me never adds one that only goes in by hand", () => {
		const mythic = weapon(3, { byHand: true });
		const inventory = [mythic, weapon(80), weapon(90)];
		const filled = autoFill(three, inventory);
		expect(filled.complete).toBe(false);
		expect(ids(Object.values(filled.picks))).not.toContain(mythic.id);
		expect(craftableTimes(three, inventory)).toBe(0);
		const needs = needsOf(three, inventory);
		expect(needs.map((n) => [n.need, n.have, n.byHand])).toEqual([[3, 2, 1]]);
		expect(enoughByHand(needs)).toBe(true);
	});

	test("one the player picked stays, and Fill for me adds the rest", () => {
		const mythic = weapon(3, { byHand: true });
		const { complete, picks } = autoFill(
			three,
			[mythic, weapon(80), weapon(90)],
			{ "in:1": mythic }
		);
		expect(complete).toBe(true);
		expect(pickAt(picks, "in:1")?.id).toBe(mythic.id);
	});

	test("a locked one is not counted as ready to pick by hand", () => {
		const needs = needsOf(three, [
			weapon(3, { byHand: true, equipped: true }),
			weapon(80),
			weapon(90),
		]);
		expect(enoughByHand(needs)).toBe(false);
		expect(needs[0]?.locked).toBe(1);
	});
});

describe("how many times", () => {
	test("counts whole crafts only", () => {
		expect(craftableTimes(bp("grind-common"), copies(ITEMS.cookies, 5))).toBe(
			2
		);
		expect(craftableTimes(bp("refine-dust"), copies(ITEMS.dust, 2))).toBe(0);
		expect(craftableTimes(bp("refine-dust"), [])).toBe(0);
	});

	test("every row must be filled each time", () => {
		const inventory = [...copies(ITEMS.blade, 10), ...copies(ITEMS.refined, 1)];
		expect(craftableTimes(bp("combine-rare"), inventory)).toBe(1);
	});

	test("the daily limit caps the count", () => {
		const forge = bp("legendary-forge");
		const inventory = [...copies(ITEMS.dna, 20), ...copies(ITEMS.refined, 12)];
		expect(craftableTimes(forge, inventory)).toBe(4);
		expect(limitLeft(forge, { "legendary-forge": 1 })).toBe(2);
		expect(craftableTimes(forge, inventory, 2)).toBe(2);
		expect(craftableTimes(forge, inventory, 0)).toBe(0);
		expect(limitLeft(bp("grind-common"), {})).toBeNull();
	});

	test("the sample player: some blueprints are ready, some are not", () => {
		const inventory = sampleState(NOW, "ready")?.inventory ?? [];
		const times = Object.fromEntries(
			SAMPLE_BLUEPRINTS.map((b) => [b.id, craftableTimes(b, inventory)])
		);
		expect(times["combine-rare"]).toBe(1);
		expect(times["legendary-forge"]).toBe(0);
		expect(times["the-nine"]).toBe(0);
		expect(times["triple-xp"]).toBe(0);
		expect(times["supply-chest"]).toBe(1);
		const none = sampleState(NOW, "none")?.inventory ?? [];
		expect(SAMPLE_BLUEPRINTS.every((b) => craftableTimes(b, none) === 0)).toBe(
			true
		);
	});
});

describe("what is missing", () => {
	test("per row: need, have and locked", () => {
		const inventory = [
			...copies(ITEMS.dna, 3),
			own(ITEMS.energyBall, { favourite: true }),
			own(ITEMS.refined),
		];
		const needs = needsOf(bp("legendary-forge"), inventory);
		expect(needs.map((n) => [n.need, n.have, n.locked])).toEqual([
			[5, 3, 1],
			[3, 1, 0],
		]);
		expect(missingText(needs)).toBe("2 Epic items and 2 × Refined Dust");
		const oneShort = needsOf(bp("legendary-forge"), [
			...copies(ITEMS.dna, 5),
			...copies(ITEMS.refined, 2),
		]);
		expect(missingText(oneShort)).toBe("1 × Refined Dust");
	});

	test("locked items are named only for a row that is short", () => {
		const epic = own(ITEMS.energyBall, { favourite: true });
		const inventory = [
			epic,
			own(ITEMS.dna, { uncraftable: true }),
			own(ITEMS.cookies, { equipped: true }),
			...copies(ITEMS.refined, 3),
			own(ITEMS.refined, { listed: true }),
		];
		const needs = needsOf(bp("legendary-forge"), inventory);
		expect(freeableFor(needs, inventory)).toEqual([epic]);
	});

	test("a long list is cut short", () => {
		const text = missingText(needsOf(bp("the-nine"), []));
		expect(text).toBe("Scout Card, Soldier Card, and 7 more");
	});

	test("phrases", () => {
		expect(inputPhrase(row("combine-duplicates"))).toBe(
			"3 copies of one Common item"
		);
		expect(inputPhrase(row("reroll-rare-trail"))).toBe("1 Rare trail");
		expect(inputPhrase(row("reroll-rare-trail", 1))).toBe("Scrap Dust");
	});
});
