// The Zombie Horde Egg (#887) and the Grave Surprise (#1252): on sale once, given
// in game so an undelivered one is refunded, and the egg is in the Basket of Eggs.
import { describe, expect, test } from "bun:test";

import { canFail } from "@hype/contracts/item-fail-chance";
import { isMvmOnlyItem } from "@hype/contracts/item-modes";
import {
	BASKET_OF_EGGS_IDS,
	CONSUMABLE_FUNCTIONS,
	SERVER_SIDE_CONSUMABLES,
} from "@hype/game-contract";
import { deliverableItems, RELEASED_ITEMS } from "./released-items";
import { GRAVE_SURPRISE, ZOMBIE_HORDE_EGG } from "./zombie-items";

const ITEMS = [ZOMBIE_HORDE_EGG, GRAVE_SURPRISE];

describe("the zombie items (#887, #1252)", () => {
	test("have their own ids, names, pictures and functions", () => {
		expect(ITEMS.map((i) => [i.legacyId, i.name, i.function, i.image])).toEqual(
			[
				[
					4114,
					"Zombie Horde Egg",
					"Item_ZombieHordeEgg",
					"art/items/zombie-horde-egg.webp",
				],
				[
					4115,
					"Grave Surprise",
					"Item_GraveSurprise",
					"art/items/grave-surprise.webp",
				],
			]
		);
		for (const zombie of ITEMS) {
			for (const key of ["function", "legacyId", "name"] as const) {
				expect(
					RELEASED_ITEMS.filter((item) => item[key] === zombie[key])
				).toEqual([zombie]);
			}
		}
	});

	test("are on sale once, on normal servers too, and stay refundable", () => {
		const known: readonly string[] = CONSUMABLE_FUNCTIONS;
		const serverSide: readonly string[] = SERVER_SIDE_CONSUMABLES;
		for (const zombie of ITEMS) {
			expect(
				deliverableItems().filter((i) => i.legacyId === zombie.legacyId)
			).toHaveLength(1);
			expect(known).toContain(zombie.function);
			expect(serverSide).not.toContain(zombie.function);
			expect(isMvmOnlyItem(zombie)).toBe(false);
			expect(zombie.description).toContain(
				"Works on normal servers and in MvM, not in Dodgeball or boss modes."
			);
		}
	});

	test("the egg is one of the Basket of Eggs and can fail like the others", () => {
		const eggs: readonly number[] = BASKET_OF_EGGS_IDS;
		expect(eggs).toContain(ZOMBIE_HORDE_EGG.legacyId);
		expect(canFail(ZOMBIE_HORDE_EGG)).toBe(true);
	});

	test("the Grave Surprise is spent on the death, so it never fails", () => {
		expect(canFail(GRAVE_SURPRISE)).toBe(false);
		expect(GRAVE_SURPRISE.description).toContain("it stays yours");
	});
});
