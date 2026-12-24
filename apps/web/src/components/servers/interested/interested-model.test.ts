/// <reference types="bun" />
import { describe, expect, test } from "bun:test";
import {
	INTERESTED_MS,
	INTERESTED_NEEDED,
	INTERESTED_NOTICE,
	type InterestedPerson,
} from "@hype/contracts/interested";

import {
	countLine,
	helpLine,
	isFresh,
	joinedPlaylist,
	noticeTarget,
	unnamedLine,
} from "./interested-model";

const NOW = Date.parse("2026-12-25T12:00:00.000Z");
const at = (ms: number) => new Date(NOW + ms).toISOString();
const people = (count: number): InterestedPerson[] =>
	Array.from({ length: count }, (_, n) => ({
		avatar: "",
		flair: null,
		name: `P${n}`,
		steamId: `7656119800000000${n}`,
	}));

describe("the lines", () => {
	test("say how many are missing until enough are interested", () => {
		expect(countLine({ count: 0 })).toBe("Nobody is interested yet");
		expect(countLine({ count: 3 })).toBe(
			`3 of ${INTERESTED_NEEDED} interested`
		);
		expect(countLine({ count: INTERESTED_NEEDED })).toBe(
			`${INTERESTED_NEEDED} interested`
		);
	});

	test("explain what happens at the number, and when it ends", () => {
		const before = helpLine({ count: 1, mine: false, until: null }, NOW);
		expect(before).toContain(`At ${INTERESTED_NEEDED} players`);
		expect(before).toContain("Join button");
		const mine = { count: 1, mine: true, until: at(42.2 * 60_000) };
		expect(helpLine(mine, NOW)).toContain("Ends in 43 minutes");
		expect(helpLine({ ...mine, until: at(1) }, NOW)).toContain("in 1 minute,");
		expect(helpLine({ ...mine, count: INTERESTED_NEEDED }, NOW)).not.toContain(
			"You get a notice"
		);
	});

	test("count who is not named", () => {
		expect(unnamedLine({ count: 2, hidden: 0, people: people(2) })).toBeNull();
		expect(unnamedLine({ count: 3, hidden: 1, people: people(2) })).toBe(
			"And 1 private profile."
		);
		expect(unnamedLine({ count: 7, hidden: 2, people: people(2) })).toBe(
			"And 3 more and 2 private profiles."
		);
	});
});

describe("the notice", () => {
	const notice = (href: string | null, type: string = INTERESTED_NOTICE) =>
		noticeTarget({ href, type });

	test("knows what to join from its link", () => {
		expect(notice("/servers?join=mode%3Amvm-x1000")).toEqual({
			kind: "mode",
			playlist: "mvm-x1000",
		});
		expect(
			notice("/leaderboards/missions/x?join=mission%3Amvm_decoy%2Fmvm_decoy")
		).toEqual({ kind: "mission", map: "mvm_decoy", mission: "mvm_decoy" });
		expect(notice("/servers?join=javascript%3A1")).toBeNull();
		expect(notice("/servers")).toBeNull();
		expect(notice(null)).toBeNull();
		expect(notice("/servers?join=mode%3Amvm", "lfg.invite")).toBeNull();
	});

	test("has a Join button for as long as the interest lasts", () => {
		expect(isFresh({ createdAt: at(1 - INTERESTED_MS) }, NOW)).toBe(true);
		expect(isFresh({ createdAt: at(-INTERESTED_MS) }, NOW)).toBe(false);
	});

	test("opens the Play page on its playlist", () => {
		expect(joinedPlaylist("mode:mvm-x1000")).toBe("mvm-x1000");
		expect(joinedPlaylist("server:0123456789abcdef01234567")).toBeNull();
		expect(joinedPlaylist(null)).toBeNull();
	});
});
