// Struck by Lightning (#292), Team Criticals (#293), Lucky RTD (#278) and Cash
// Magnet (#269) are released with their function in the game contract. The game
// server applies them after the consume and can give the unit back, so none of
// them is a server-side consumable.
import { describe, expect, test } from "bun:test";

import {
	CONSUMABLE_FUNCTIONS,
	SERVER_SIDE_CONSUMABLES,
} from "@hype/game-contract";
import { LUCK_ITEMS } from "./luck-items";
import { deliverableItems, RELEASED_ITEMS } from "./released-items";

describe("lightning, team crits, lucky RTD and cash magnet", () => {
	test("each item has its own id, function, price and picture", () => {
		expect(
			LUCK_ITEMS.map((i) => [i.legacyId, i.function, i.quality, i.price])
		).toEqual([
			[4960, "Item_StruckByLightning", "Uncommon", 2999],
			[4961, "Item_TeamCriticals", "Rare", 3999],
			[4962, "Item_LuckyRTD", "Rare", 3999],
			[4963, "Item_CashMagnet", "Rare", 3999],
		]);
		expect(LUCK_ITEMS.map((i) => i.image)).toEqual([
			"art/items/struck-by-lightning.webp",
			"art/items/team-criticals.webp",
			"art/items/lucky-rtd.webp",
			"art/items/cash-magnet.webp",
		]);
		for (const item of LUCK_ITEMS) {
			expect(item.description).toContain("refused and not spent");
		}
	});

	test("they are released once and on sale with the game contract", () => {
		for (const item of LUCK_ITEMS) {
			const same = (i: { legacyId: number }) => i.legacyId === item.legacyId;
			expect(RELEASED_ITEMS.filter(same)).toEqual([item]);
			expect(deliverableItems().filter(same)).toEqual([item]);
		}
	});

	test("the game applies them, so an undelivered one can be refunded", () => {
		const known: readonly string[] = CONSUMABLE_FUNCTIONS;
		const serverSide: readonly string[] = SERVER_SIDE_CONSUMABLES;
		for (const item of LUCK_ITEMS) {
			expect(known).toContain(item.function);
			expect(serverSide).not.toContain(item.function);
		}
	});
});
