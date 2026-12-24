// The Halloween spell items (#1681): one item per spell of the game contract,
// priced with the other consumables, and on sale only with its own picture.
import { describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { itemSearchMatcher, itemSearchText } from "@hype/contracts/item-search";
import { StoreItemModel } from "@hype/db";
import {
	CONSUMABLE_FUNCTIONS,
	SERVER_SIDE_CONSUMABLES,
	SPELLS,
} from "@hype/game-contract";

import { setupInventoryDatabase } from "./inventory.fixtures";
import { PAINT_CAN_ITEMS } from "./paint-items";
import { SAY_SOUND_FIRST_ID } from "./say-sound-items";
import {
	ensureSpellItems,
	SPELL_FIRST_ID,
	SPELL_ITEMS,
	spellItemsOnSale,
} from "./spell-items";

setupInventoryDatabase();

const PICTURE = /^art\/items\/spell-[a-z-]+\.webp$/;
const PUBLIC = join(import.meta.dir, "../../../../..", "apps/web/public");
const item = (fn: string) => SPELL_ITEMS.find((i) => i.function === fn);

describe("Halloween spell items (#1681)", () => {
	test("one consumable per spell, with its own id, name and picture path", () => {
		const functions: readonly string[] = CONSUMABLE_FUNCTIONS;
		const serverSide: readonly string[] = SERVER_SIDE_CONSUMABLES;
		expect(SPELL_ITEMS.map((i) => [i.function, i.name])).toEqual(
			SPELLS.map((s) => [s.function, s.name])
		);
		expect(new Set(SPELL_ITEMS.map((i) => i.image)).size).toBe(SPELLS.length);
		for (const spell of SPELL_ITEMS) {
			expect(functions).toContain(spell.function);
			// Shown in game, so a spell that cannot go on is refunded.
			expect(serverSide).not.toContain(spell.function);
			expect(spell.image).toMatch(PICTURE);
			expect(spell.description).toContain("left them for 10 minutes");
			expect(spell.description).toContain("Refused and not spent");
		}
		expect(item("Item_SpellMedicsBloodCurdlingBellow")?.image).toBe(
			"art/items/spell-medics-blood-curdling-bellow.webp"
		);
	});

	test("a search for spell or halloween finds every one", () => {
		for (const search of ["spell", "halloween", "Halloween spell"]) {
			const found = itemSearchMatcher(search);
			expect(SPELL_ITEMS.filter((i) => !found(itemSearchText(i)))).toEqual([]);
		}
	});

	test("legacy ids clear of the paint cans and the say sounds", () => {
		const ids = SPELL_ITEMS.map((i) => i.legacyId);
		expect(ids).toEqual(ids.map((_, row) => SPELL_FIRST_ID + row));
		expect(Math.max(...PAINT_CAN_ITEMS.map((i) => i.legacyId))).toBeLessThan(
			SPELL_FIRST_ID
		);
		expect(Math.max(...ids)).toBeLessThan(SAY_SOUND_FIRST_ID);
	});

	test("prices by what a spell shows", () => {
		const tier = (fn: string) => [item(fn)?.quality, item(fn)?.price];
		expect(tier("Item_SpellTeamSpiritFootprints")).toEqual(["Uncommon", 2999]);
		expect(tier("Item_SpellSpysCreepyCroon")).toEqual(["Uncommon", 2999]);
		expect(tier("Item_SpellDieJob")).toEqual(["Rare", 3999]);
		expect(tier("Item_SpellSquashRockets")).toEqual(["Rare", 3999]);
		expect(tier("Item_SpellExorcism")).toEqual(["Epic", 7999]);
	});

	test("the text says where and as which class to use it", () => {
		expect(item("Item_SpellDieJob")?.description).toContain("in a spawn room");
		expect(item("Item_SpellGourdGrenades")?.description).toContain(
			"Use it as the Demoman"
		);
		expect(item("Item_SpellHeadlessHorseshoes")?.description).toContain(
			"asked before a new one replaces it"
		);
	});

	test("only a spell with its own picture is on sale", () => {
		expect(spellItemsOnSale([])).toEqual([]);
		for (const spell of spellItemsOnSale()) {
			expect(existsSync(join(PUBLIC, spell.image))).toBe(true);
		}
	});

	test("ensure adds each spell once", async () => {
		const ready = spellItemsOnSale(["Item_SpellDieJob"]);
		expect(await ensureSpellItems([])).toBe(0);
		expect(await ensureSpellItems(ready)).toBe(1);
		expect(await ensureSpellItems(ready)).toBe(0);
		const row = await StoreItemModel.findOne({
			function: "Item_SpellDieJob",
		}).lean();
		expect(row?.name).toBe("Die Job");
		expect(row?.type).toBe("Consumable");
		expect(row?.price).toBe(3999);
	});
});
