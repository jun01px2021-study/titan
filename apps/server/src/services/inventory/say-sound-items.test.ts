/// <reference types="bun" />

/** The Say Sound shop items (#1697): every sound on sale once. */
import { describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { SAY_SOUNDS } from "@hype/contracts/say-sounds";
import { itemKindOf } from "@hype/contracts/staff-item-kinds";

import { slotsForType } from "./loadout-slots";
import { SAY_SOUND_ITEMS } from "./say-sound-items";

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

describe("Say Sound items", () => {
	test("one item per sound, of the kind the game reads", () => {
		expect(SAY_SOUND_ITEMS.map((i) => i.function)).toEqual(
			SAY_SOUNDS.map((sound) => sound.slug)
		);
		for (const item of SAY_SOUND_ITEMS) {
			expect(itemKindOf(item.type, item.function)).toBe("saySound");
		}
	});

	test("their own ids, names, words and functions", () => {
		const total = SAY_SOUNDS.length;
		expect(new Set(SAY_SOUND_ITEMS.map((i) => i.legacyId)).size).toBe(total);
		expect(new Set(SAY_SOUND_ITEMS.map((i) => i.name)).size).toBe(total);
		expect(new Set(SAY_SOUNDS.map((s) => s.slug)).size).toBe(total);
		expect(new Set(SAY_SOUNDS.map((s) => s.word)).size).toBe(total);
	});

	test("each says its word, has a price and a picture", () => {
		for (const [row, item] of SAY_SOUND_ITEMS.entries()) {
			expect(item.description).toContain(`"${SAY_SOUNDS[row]?.word}"`);
			expect(item.price).toBeGreaterThan(0);
			expect(existsSync(join(PUBLIC, item.image))).toBe(true);
		}
	});

	test("needs no loadout slot", () => {
		expect(slotsForType(SAY_SOUND_ITEMS[0]?.type ?? "")).toEqual([]);
	});
});
