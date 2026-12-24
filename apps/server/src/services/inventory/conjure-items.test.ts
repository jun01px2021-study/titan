// The Spell Caller (#290), Chain Lightning (#270), Meteor Shower (#279) and Air
// Dive (#266): listed once the game contract knows them, given in game so an
// undelivered one is refunded, and priced with their closest neighbours.
import { describe, expect, test } from "bun:test";

import { isMvmOnlyItem } from "@hype/contracts/item-modes";
import {
	CONSUMABLE_FUNCTIONS,
	SERVER_SIDE_CONSUMABLES,
} from "@hype/game-contract";
import {
	AIR_DIVE,
	CHAIN_LIGHTNING,
	CONJURE_ITEMS,
	METEOR_SHOWER,
	SPELL_CALLER,
} from "./conjure-items";
import {
	DEFLATOR,
	deliverableItems,
	GIANT_YOURSELF,
	HOT_POTATO,
	RANDOM_TELEPORT,
	RELEASED_ITEMS,
} from "./released-items";

describe("conjure items (#290, #270, #279, #266)", () => {
	test("each item has its own id, name, picture and function", () => {
		expect(
			CONJURE_ITEMS.map((i) => [i.legacyId, i.name, i.function, i.image])
		).toEqual([
			[4968, "Spell Caller", "Item_SpellCaller", "art/items/spell-caller.webp"],
			[
				4969,
				"Chain Lightning",
				"Item_ChainLightning",
				"art/items/chain-lightning.webp",
			],
			[
				4970,
				"Meteor Shower",
				"Item_MeteorShower",
				"art/items/meteor-shower.webp",
			],
			[4971, "Air Dive", "Item_AirDive", "art/items/air-dive.webp"],
		]);
	});

	test("on sale next to each other, once each", () => {
		const first = RELEASED_ITEMS.indexOf(SPELL_CALLER);
		expect(first).toBeGreaterThan(-1);
		expect(RELEASED_ITEMS.slice(first, first + CONJURE_ITEMS.length)).toEqual(
			CONJURE_ITEMS
		);
		const listed = deliverableItems().map((i) => i.legacyId);
		for (const item of CONJURE_ITEMS) {
			expect(listed.filter((id) => id === item.legacyId)).toHaveLength(1);
		}
	});

	test("the game contract knows them, and they stay refundable", () => {
		const known: readonly string[] = CONSUMABLE_FUNCTIONS;
		const serverSide: readonly string[] = SERVER_SIDE_CONSUMABLES;
		for (const item of CONJURE_ITEMS) {
			expect(known).toContain(item.function);
			expect(serverSide).not.toContain(item.function);
			expect(isMvmOnlyItem(item)).toBe(false);
			expect(item.description).toContain("Refused and not spent");
			expect(item.description).toContain(
				"boss modes, Prop Hunt, Deathrun, Slender and Dodgeball"
			);
		}
	});

	test("only the Spell Caller is refused in MvM, where robots drop spells", () => {
		const refusedInMvm = CONJURE_ITEMS.filter((i) =>
			i.description.includes("in MvM")
		);
		expect(refusedInMvm).toEqual([SPELL_CALLER]);
	});

	test("priced with their closest neighbours", () => {
		const cost = (i: { price: number; quality: string }) => [
			i.quality,
			i.price,
		];
		expect(cost(SPELL_CALLER)).toEqual(cost(HOT_POTATO));
		expect(cost(CHAIN_LIGHTNING)).toEqual(cost(DEFLATOR));
		expect(cost(METEOR_SHOWER)).toEqual(cost(GIANT_YOURSELF));
		expect(cost(AIR_DIVE)).toEqual(cost(RANDOM_TELEPORT));
	});
});
