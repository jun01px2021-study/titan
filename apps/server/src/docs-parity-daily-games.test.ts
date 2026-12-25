// The Daily Games docs pages quote the game's rules: every number on them is
// compared with what the server deals and pays. Pure: no database.
import { describe, expect, test } from "bun:test";

import {
	LOCKER_COUNT,
	PAIRS,
	TRIES,
} from "@hype/contracts/daily-games/locker-match";
import {
	CHECKPOINTS,
	SIGN_MAX,
	SIGN_MIN,
} from "@hype/contracts/daily-games/payload-push";
import {
	BONUS_ONE_IN,
	REWARD_TIERS,
	WEEKLY_BONUS,
} from "@hype/contracts/daily-games/rewards";
import { CRATE_COUNT } from "@hype/contracts/daily-games/supply-drop";
import { MAX_COINS, WEEK_SIZE } from "@hype/contracts/daily-games/week";

import { doc } from "@/testing/docs";

const SPACES = /\s+/gu;
/** A page on one line, so a sentence is found across its line ends. */
const flat = (path: string) => doc(path).replace(SPACES, " ");
const page = flat("casino/daily-games.mdx");
const WORDS: Record<number, string> = { 3: "Three", 4: "four", 8: "Eight" };

describe("the Daily Games docs quote the game's rules", () => {
	test("the coin, the pocket and the week card", () => {
		expect(page).toContain(`up to **${MAX_COINS} coins**`);
		expect(page).toContain(`The **${WEEK_SIZE}th stamp** pays`);
	});

	test("the three games", () => {
		expect(page).toContain(`${WORDS[CRATE_COUNT]} crates hold`);
		expect(page).toContain(`a number from ${SIGN_MIN} to ${SIGN_MAX}.`);
		expect(page).toContain(`${CHECKPOINTS} right calls reach the end`);
		expect(page).toContain(
			`${WORDS[LOCKER_COUNT]} lockers hide ${WORDS[PAIRS]} pairs`
		);
		expect(page).toContain(`You have ${TRIES} tries`);
	});

	test("what every result pays", () => {
		for (const { gems, label, xp } of Object.values(REWARD_TIERS).flat()) {
			expect(page).toContain(`| ${label} | ${gems[0]} to ${gems[1]} | ${xp} |`);
		}
	});

	test("the extras and the weekly bonus", () => {
		const { cosmetic, expPack } = BONUS_ONE_IN;
		const { cosmeticOneIn, gems, xp } = WEEKLY_BONUS;
		expect(page).toContain(`**1 in ${expPack}** plays also gives an EXP Pack`);
		expect(page).toContain(`**1 in ${cosmetic}** a cosmetic`);
		expect(page).toContain(`**${gems} gems**, **${xp} XP** and an EXP Pack`);
		expect(page).toContain(`1 in ${cosmeticOneIn} times a cosmetic`);
		const where = flat("economy/where-to-get-it.mdx");
		expect(where).toContain(
			`| 1 in ${cosmetic} a play, 1 in ${cosmeticOneIn} with the ${WEEK_SIZE}th stamp of a week |`
		);
		expect(where).toContain(`1 in ${expPack} plays of [Daily Games]`);
	});
});
