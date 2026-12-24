// Entrance Themes (#303) and Spray Sounds (#306): the rows the shop and the
// game share.
import { describe, expect, test } from "bun:test";

import {
	ENTRANCE_THEME_FUNCTION_FORMAT,
	ENTRANCE_THEME_ITEM_TYPE,
	ENTRANCE_THEME_MAX_SECONDS,
	ENTRANCE_THEMES,
	SPRAY_SOUND_FUNCTION_FORMAT,
	SPRAY_SOUND_ITEM_TYPE,
	SPRAY_SOUND_MAX_SECONDS,
	SPRAY_SOUNDS,
} from "./entrance-spray-sounds";
import { itemKindOf } from "./staff-item-kinds";
import { isStrangeableItemType } from "./strange-tools";

const SLUG = /^[a-z][a-z_]{2,30}$/;
const FILE = /^[a-z0-9_/]+\.(?:mp3|wav)$/;

const LISTS = [
	{
		format: ENTRANCE_THEME_FUNCTION_FORMAT,
		kind: "entranceTheme" as const,
		most: ENTRANCE_THEME_MAX_SECONDS,
		sounds: ENTRANCE_THEMES,
		type: ENTRANCE_THEME_ITEM_TYPE,
	},
	{
		format: SPRAY_SOUND_FUNCTION_FORMAT,
		kind: "spraySound" as const,
		most: SPRAY_SOUND_MAX_SECONDS,
		sounds: SPRAY_SOUNDS,
		type: SPRAY_SOUND_ITEM_TYPE,
	},
];

for (const { format, kind, most, sounds, type } of LISTS) {
	describe(type, () => {
		test("every sound is there once, with a game file", () => {
			expect(new Set(sounds.map((s) => s.slug)).size).toBe(sounds.length);
			expect(new Set(sounds.map((s) => s.name)).size).toBe(sounds.length);
			expect(new Set(sounds.map((s) => s.file)).size).toBe(sounds.length);
			for (const { file, slug } of sounds) {
				expect(slug).toMatch(SLUG);
				expect(file).toMatch(FILE);
			}
		});

		test("every sound is short", () => {
			for (const { name, seconds } of sounds) {
				expect([name, seconds > 0 && seconds <= most]).toEqual([name, true]);
			}
		});

		test("staff can only pick a sound of the list", () => {
			for (const { slug } of sounds) {
				expect(format.test(slug)).toBe(true);
				expect(itemKindOf(type, slug)).toBe(kind);
			}
			for (const slug of ["", "nope", `${sounds[0]?.slug}x`, "../boot"]) {
				expect(format.test(slug)).toBe(false);
			}
		});

		test("can be Strange, like everything with a loadout slot", () => {
			expect(isStrangeableItemType(type)).toBe(true);
		});
	});
}
