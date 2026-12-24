// Numbers in bot replies are whole: no raw decimals in XP or counts.
import { describe, expect, test } from "bun:test";

import { cardKind } from "../src/cards/registry";
import { leaderboardLine } from "../src/commands";
import { escapeName } from "../src/interaction";
import { cleanName, levelText } from "../src/text";
import { SITE_HOST } from "./card-fixtures";
import { fixturePlayer } from "./player-fixtures";

/** A raw decimal in front of "XP". */
const DECIMAL_XP_RE = /\d\.\d+ XP/;

describe("leaderboard numbers", () => {
	test("country XP is rounded to a whole number with thousands separators", () => {
		const line = leaderboardLine("countries", {
			countryCode: "VN",
			name: "Vietnam",
			players: 1234.6,
			rank: 1,
			score: 1_680_186_942.23,
		});
		expect(line).toContain("1,680,186,942 XP");
		expect(line).toContain("1,235 players");
		expect(line).not.toMatch(DECIMAL_XP_RE);
	});

	test("player XP rounds half up and keeps the KDR's two decimals", () => {
		const line = leaderboardLine("overall", {
			countryCode: null,
			kdr: 1.5,
			level: 40,
			name: "Player",
			rank: 2,
			score: 1_429_918_030.5,
		});
		expect(line).toContain("1,429,918,031 XP");
		expect(line).toContain("1.50 KDR");
	});
});

describe("rebirths", () => {
	test("the level is the plain current one, also after a rebirth (#1916)", () => {
		expect(levelText(fixturePlayer({ level: 12, rebirths: 2 }))).toBe("12");
		expect(levelText({ level: 1000 })).toBe("1,000");
	});

	test("a leaderboard line and the rank card's description show no mark", () => {
		const row = { countryCode: null, name: "Player", rank: 1, score: 10 };
		expect(
			leaderboardLine("overall", { ...row, level: 3, rebirths: 1 })
		).toContain("Lv 3 ·");
		const spec = {
			kind: "rank",
			player: fixturePlayer({ level: 4, rebirths: 2 }),
			site: SITE_HOST,
		} as const;
		expect(cardKind(spec).describe(spec)).toContain("level 4");
	});
});

describe("colour codes in names", () => {
	test("are not shown, and a # that is no code stays", () => {
		expect(cleanName("<#ef8141>Poot Man")).toBe("Poot Man");
		expect(cleanName("#ff0000Red #1 Fan")).toBe("Red #1 Fan");
		expect(escapeName("<#ef8141>")).toBe("Unnamed");
	});
});
