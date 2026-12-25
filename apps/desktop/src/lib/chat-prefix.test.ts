/// <reference types="bun" />
import { describe, expect, test } from "bun:test";

import { prefixOptions } from "./chat-prefix";

const LEVEL = 2;
const TITAN_PLUS = 21;
const ADMIN = 24;
const SEASON_RANK = 27;
const GUILD_TAG = 30;
const TITLE = 32;

const find = (value: number, locked: number[], saved = LEVEL) =>
	prefixOptions({ locked, value: saved }).find(
		(option) => option.value === String(value)
	);

describe("chat prefix choices", () => {
	test("what the player has can be picked", () => {
		expect(find(SEASON_RANK, [])).toEqual({
			label: "Season Rank",
			value: String(SEASON_RANK),
		});
	});

	test("what they still have to earn is left out", () => {
		expect(find(SEASON_RANK, [SEASON_RANK])).toBeUndefined();
		expect(find(GUILD_TAG, [GUILD_TAG])).toBeUndefined();
		expect(find(TITLE, [TITLE])).toBeUndefined();
		expect(find(TITLE, [])).toEqual({ label: "Title", value: String(TITLE) });
	});

	test("the saved one stays, and says there is none now", () => {
		expect(find(GUILD_TAG, [GUILD_TAG], GUILD_TAG)).toMatchObject({
			disabled: true,
			note: "You have none now",
		});
	});

	test("what needs Titan+ or a role says so and cannot be picked", () => {
		const locked = [TITAN_PLUS, ADMIN];
		expect(find(TITAN_PLUS, locked)).toMatchObject({
			disabled: true,
			note: "Needs Titan+",
		});
		expect(find(ADMIN, locked)).toMatchObject({
			disabled: true,
			note: "Admins only",
		});
	});
});
