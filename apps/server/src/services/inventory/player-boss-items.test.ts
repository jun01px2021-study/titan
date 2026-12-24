// The "Be the X" items (#1229) are released with their function in the game
// contract. The game server applies them after the consume and can give the
// unit back, so none of them is a server-side consumable.
import { describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { join } from "node:path";

import {
	CONSUMABLE_FUNCTIONS,
	SERVER_SIDE_CONSUMABLES,
} from "@hype/game-contract";
import { givesRandomItem } from "../commerce/random-items";
import { PLAYER_BOSS_ITEMS } from "./player-boss-items";
import {
	deliverableItems,
	HORSEMANN_EGG,
	LEGEND_EGG_ITEMS,
	RELEASED_ITEMS,
} from "./released-items";

const PUBLIC = join(import.meta.dir, "../../../../web/public");

describe("the Be the X items", () => {
	test("each item has its own id, function and name", () => {
		expect(
			PLAYER_BOSS_ITEMS.map((i) => [i.legacyId, i.function, i.name])
		).toEqual([
			[4980, "Item_BeHorsemann", "Be the Horsemann"],
			[4981, "Item_BeMerasmus", "Be the Merasmus"],
			[4982, "Item_BeLegend1", "Be Legend I"],
			[4983, "Item_BeLegend2", "Be Legend II"],
			[4984, "Item_BeLegend3", "Be Legend III"],
			[4985, "Item_BeLegend4", "Be Legend IV"],
			[4986, "Item_BeLegend5", "Be Legend V"],
			[4987, "Item_BeLegend6", "Be Legend VI"],
			[4988, "Item_BeLegend7", "Be Legend VII"],
			[4996, "Item_BeSaxtonHale", "Be the Saxton Hale"],
		]);
	});

	test("price and rarity are those of the matching egg", () => {
		for (const item of PLAYER_BOSS_ITEMS) {
			expect(item.price).toBe(HORSEMANN_EGG.price);
			expect(item.quality).toBe(HORSEMANN_EGG.quality);
			expect(item.description).toContain("refused and not spent");
			expect(item.description).toContain("Both teams can fight you");
		}
		expect(PLAYER_BOSS_ITEMS.slice(2, 9).map((i) => i.image)).toEqual(
			LEGEND_EGG_ITEMS.map((i) => i.image)
		);
	});

	test("every picture is on the site", () => {
		for (const item of PLAYER_BOSS_ITEMS) {
			expect(existsSync(join(PUBLIC, item.image))).toBe(true);
		}
	});

	test("they are released once with the game contract", () => {
		for (const item of PLAYER_BOSS_ITEMS) {
			const same = (i: { legacyId: number }) => i.legacyId === item.legacyId;
			expect(RELEASED_ITEMS.filter(same)).toEqual([item]);
			expect(deliverableItems().filter(same)).toEqual([item]);
		}
	});

	test("the game applies them, so an undelivered one can be refunded", () => {
		const known: readonly string[] = CONSUMABLE_FUNCTIONS;
		const serverSide: readonly string[] = SERVER_SIDE_CONSUMABLES;
		for (const item of PLAYER_BOSS_ITEMS) {
			expect(known).toContain(item.function);
			expect(serverSide).not.toContain(item.function);
			expect(givesRandomItem(item)).toBe(false);
		}
	});
});
