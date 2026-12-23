/// <reference types="bun" />

/** The custom Taunt shop items (#1696): every taunt on sale once, with its author. */
import { describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { itemKindOf } from "@hype/contracts/staff-item-kinds";
import { TAUNTS } from "@hype/contracts/taunts";

import { slotsForType } from "./loadout-slots";
import { SAY_SOUND_ITEMS } from "./say-sound-items";
import { TAUNT_ITEMS } from "./taunt-items";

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

describe("custom Taunt items", () => {
	test("one item per taunt, of the kind the game reads", () => {
		expect(TAUNT_ITEMS.map((i) => i.function)).toEqual(
			TAUNTS.map((taunt) => taunt.slug)
		);
		for (const item of TAUNT_ITEMS) {
			expect(itemKindOf(item.type, item.function)).toBe("taunt");
		}
	});

	test("their own ids and names, clear of the say sounds", () => {
		const ids = [...SAY_SOUND_ITEMS, ...TAUNT_ITEMS].map((i) => i.legacyId);
		expect(new Set(ids).size).toBe(ids.length);
		expect(new Set(TAUNT_ITEMS.map((i) => i.name)).size).toBe(TAUNTS.length);
	});

	test("each says its command, its author and the licence, and has a price", () => {
		for (const [row, item] of TAUNT_ITEMS.entries()) {
			const taunt = TAUNTS[row];
			expect(item.description).toContain(`!${taunt?.slug} `);
			expect(item.description).toContain(
				`Animation by ${taunt?.author} (${taunt?.licence})`
			);
			expect(item.price).toBeGreaterThan(0);
		}
	});

	test("the site has their pictures", () => {
		for (const { image } of TAUNT_ITEMS) {
			expect(existsSync(join(PUBLIC, image))).toBe(true);
		}
	});

	test("needs no loadout slot", () => {
		expect(slotsForType(TAUNT_ITEMS[0]?.type ?? "")).toEqual([]);
	});
});
