/// <reference types="bun" />

/** The Say Sound shop items (#1697): every sound on sale once. */
import { describe, expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { SAY_SOUNDS } from "@hype/contracts/say-sounds";
import { itemKindOf } from "@hype/contracts/staff-item-kinds";

import { slotsForType } from "./loadout-slots";
import { SAY_SOUND_ITEMS } from "./say-sound-items";

const WEB = join(import.meta.dir, "..", "..", "..", "..", "..", "apps", "web");
/** The site's list of pictures it draws itself, and what each is drawn as. */
const DRAWN = readFileSync(
	join(WEB, "src", "components", "items", "generated-art.tsx"),
	"utf8"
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

	test("each says its word and has a price", () => {
		for (const [row, item] of SAY_SOUND_ITEMS.entries()) {
			expect(item.description).toContain(`"${SAY_SOUNDS[row]?.word}"`);
			expect(item.price).toBeGreaterThan(0);
		}
	});

	test("the site draws their picture: a horn", () => {
		for (const { image } of SAY_SOUND_ITEMS) {
			expect(DRAWN).toContain(`"${image}": "sound"`);
		}
		expect(DRAWN).toContain('<Prop name="horn" paints=');
		for (const file of ["horn.webp", "horn-a.webp"]) {
			expect(existsSync(join(WEB, "public", "art", "drawn", file))).toBe(true);
		}
	});

	test("needs no loadout slot", () => {
		expect(slotsForType(SAY_SOUND_ITEMS[0]?.type ?? "")).toEqual([]);
	});
});
