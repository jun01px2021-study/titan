// Round Start Music and Round Music (#305): the rows the shop and the game share.
import { describe, expect, test } from "bun:test";

import {
	ROUND_MUSIC,
	ROUND_MUSIC_FUNCTION_FORMAT,
	ROUND_MUSIC_ITEM_TYPE,
	ROUND_START_MUSIC,
	ROUND_START_MUSIC_FUNCTION_FORMAT,
	ROUND_START_MUSIC_ITEM_TYPE,
	ROUND_START_MUSIC_MAX_SECONDS,
} from "./round-music";
import { itemKindOf } from "./staff-item-kinds";
import { isStrangeableItemType } from "./strange-tools";

const SLUG = /^[a-z][a-z0-9_]{2,30}$/;
const FILE = /^[a-z0-9_/-]+\.(?:mp3|wav)$/;

const LISTS = [
	{
		format: ROUND_START_MUSIC_FUNCTION_FORMAT,
		kind: "roundStartMusic" as const,
		tracks: ROUND_START_MUSIC,
		type: ROUND_START_MUSIC_ITEM_TYPE,
	},
	{
		format: ROUND_MUSIC_FUNCTION_FORMAT,
		kind: "roundMusic" as const,
		tracks: ROUND_MUSIC,
		type: ROUND_MUSIC_ITEM_TYPE,
	},
];

for (const { format, kind, tracks, type } of LISTS) {
	describe(type, () => {
		test("every track is there once, with a game file", () => {
			expect(new Set(tracks.map((t) => t.slug)).size).toBe(tracks.length);
			expect(new Set(tracks.map((t) => t.name)).size).toBe(tracks.length);
			expect(new Set(tracks.map((t) => t.file)).size).toBe(tracks.length);
			for (const { file, slug } of tracks) {
				expect(slug).toMatch(SLUG);
				expect(file).toMatch(FILE);
			}
		});

		test("staff can only pick a track of the list", () => {
			for (const { slug } of tracks) {
				expect(format.test(slug)).toBe(true);
				expect(itemKindOf(type, slug)).toBe(kind);
			}
			for (const slug of ["", "nope", `${tracks[0]?.slug}x`, "../boot"]) {
				expect(format.test(slug)).toBe(false);
			}
		});

		test("can be Strange, like everything with a loadout slot", () => {
			expect(isStrangeableItemType(type)).toBe(true);
		});
	});
}

describe("lengths", () => {
	test("the start of a round is not covered for long", () => {
		for (const { name, seconds } of ROUND_START_MUSIC) {
			const fits = seconds > 0 && seconds <= ROUND_START_MUSIC_MAX_SECONDS;
			expect([name, fits]).toEqual([name, true]);
		}
	});

	test("a loop is a song, not a jingle", () => {
		for (const { name, seconds } of ROUND_MUSIC) {
			expect([name, seconds > 40]).toEqual([name, true]);
		}
	});
});
