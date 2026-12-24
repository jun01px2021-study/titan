/// <reference types="bun" />

/** The custom Taunt shop items (#1696): every taunt on sale once, with its author. */
import { describe, expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { itemKindOf } from "@hype/contracts/staff-item-kinds";
import { TAUNTS } from "@hype/contracts/taunts";

import { slotsForType } from "./loadout-slots";
import { SAY_SOUND_ITEMS } from "./say-sound-items";
import { TAUNT_FIRST_ID, TAUNT_ITEMS } from "./taunt-items";

const PUBLIC = join(
	import.meta.dir,
	"..",
	"..",
	"..",
	"..",
	"..",
	"apps",
	"web",
	"public"
);

const ON_SALE = TAUNTS.filter((taunt) => !taunt.waiting);

describe("custom Taunt items", () => {
	test("one item per taunt on sale, of the kind the game reads", () => {
		expect(TAUNT_ITEMS.map((i) => i.function)).toEqual(
			ON_SALE.map((taunt) => taunt.slug)
		);
		for (const item of TAUNT_ITEMS) {
			expect(itemKindOf(item.type, item.function)).toBe("taunt");
		}
	});

	test("their own ids and names, clear of the say sounds", () => {
		const ids = [...SAY_SOUND_ITEMS, ...TAUNT_ITEMS].map((i) => i.legacyId);
		expect(new Set(ids).size).toBe(ids.length);
		expect(new Set(TAUNTS.map((taunt) => taunt.name)).size).toBe(TAUNTS.length);
		for (const item of TAUNT_ITEMS) {
			const row = TAUNTS.findIndex((taunt) => taunt.slug === item.function);
			expect(item.legacyId).toBe(TAUNT_FIRST_ID + row);
		}
	});

	test("each says its command, its author and the licence, and has a price", () => {
		for (const [row, item] of TAUNT_ITEMS.entries()) {
			const taunt = ON_SALE[row];
			expect(item.description).toContain(`!${taunt?.slug} `);
			expect(item.description).toContain(
				`Animation by ${taunt?.author} (${taunt?.licence})`
			);
			expect(item.price).toBeGreaterThan(0);
		}
	});

	test("the site has every taunt's picture, and its dance for the preview", () => {
		for (const { author, image, licence, name, slug } of TAUNTS) {
			expect(existsSync(join(PUBLIC, image))).toBe(true);
			const dance = readFileSync(join(PUBLIC, "art/taunts", `${slug}.json`));
			expect(JSON.parse(dance.toString())).toMatchObject({
				author,
				licence,
				title: name,
			});
		}
	});

	test("needs no loadout slot", () => {
		expect(slotsForType(TAUNT_ITEMS[0]?.type ?? "")).toEqual([]);
	});
});
