// The newer items of #935 (extra-items.ts): listed once the game contract knows
// them, given in game so an undelivered one is refunded, and priced with their
// closest neighbours.
import { describe, expect, test } from "bun:test";

import { isMvmOnlyItem } from "@hype/contracts/item-modes";
import {
	CONSUMABLE_FUNCTIONS,
	SERVER_SIDE_CONSUMABLES,
} from "@hype/game-contract";
import {
	BUDDY_BOND,
	DUCK_RAIN,
	EXTRA_ITEMS,
	FIREWORKS_FINALE,
	HAUNT_TICKET,
	KILL_FEED_GLOW,
	MINI_MONOCULUS,
	MOON_BOOTS,
} from "./extra-items";
import {
	deliverableItems,
	HOT_POTATO,
	RANDOM_TELEPORT,
	RELEASED_ITEMS,
} from "./released-items";

const cost = (i: { price: number; quality: string }) => [i.quality, i.price];

describe("extra items (#935)", () => {
	test("each item has its own id, name, picture and function", () => {
		expect(
			EXTRA_ITEMS.map((i) => [i.legacyId, i.name, i.function, i.image])
		).toEqual([
			[5060, "Duck Rain", "Item_DuckRain", "art/items/duck-rain.webp"],
			[5061, "Moon Boots", "Item_MoonBoots", "art/items/moon-boots.webp"],
			[5062, "Buddy Bond", "Item_BuddyBond", "art/items/buddy-bond.webp"],
			[
				5063,
				"Fireworks Finale",
				"Item_FireworksFinale",
				"art/items/fireworks-finale.webp",
			],
			[
				5064,
				"Kill Feed Glow",
				"Item_KillFeedGlow",
				"art/items/kill-feed-glow.webp",
			],
			[5065, "Haunt Ticket", "Item_HauntTicket", "art/items/haunt-ticket.webp"],
			[
				5066,
				"Mini Monoculus",
				"Item_MiniMonoculus",
				"art/items/mini-monoculus.webp",
			],
		]);
	});

	test("on sale once each, with ids nobody else has", () => {
		const listed = deliverableItems().map((i) => i.legacyId);
		for (const item of EXTRA_ITEMS) {
			expect(listed.filter((id) => id === item.legacyId)).toHaveLength(1);
			expect(
				RELEASED_ITEMS.filter((i) => i.legacyId === item.legacyId)
			).toEqual([item]);
		}
	});

	test("the game contract knows them, and they stay refundable", () => {
		const known: readonly string[] = CONSUMABLE_FUNCTIONS;
		const serverSide: readonly string[] = SERVER_SIDE_CONSUMABLES;
		for (const item of EXTRA_ITEMS) {
			expect(known).toContain(item.function);
			expect(serverSide).not.toContain(item.function);
			expect(isMvmOnlyItem(item)).toBe(false);
			expect(item.description).toContain("Refused and not spent");
			expect(item.description).toContain(
				"in MvM, boss modes, Prop Hunt, Deathrun, Slender and Dodgeball"
			);
		}
	});

	test("priced with their closest neighbours", () => {
		expect(cost(DUCK_RAIN)).toEqual(cost(HOT_POTATO));
		expect(cost(MOON_BOOTS)).toEqual(cost(HOT_POTATO));
		expect(cost(FIREWORKS_FINALE)).toEqual(cost(RANDOM_TELEPORT));
		expect(cost(KILL_FEED_GLOW)).toEqual(cost(FIREWORKS_FINALE));
		expect(cost(HAUNT_TICKET)).toEqual(cost(DUCK_RAIN));
		expect(cost(MINI_MONOCULUS)).toEqual(cost(HAUNT_TICKET));
		// A little over the others: it lasts the whole map and gives XP.
		expect(BUDDY_BOND.quality).toBe(HOT_POTATO.quality);
		expect(BUDDY_BOND.price).toBe(HOT_POTATO.price + 1000);
	});
});
