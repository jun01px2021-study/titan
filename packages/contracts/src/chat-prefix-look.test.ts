import { describe, expect, test } from "bun:test";

import {
	hexOf,
	levelTierRuns,
	type PrefixFacts,
	paintPrefix,
	prefixRuns,
	rebirthColor,
} from "./chat-prefix-look";

const text = (runs: { text: string }[] | null) =>
	(runs ?? []).map((run) => run.text).join("");

describe("hexOf", () => {
	test("reads saved colours with or without #", () => {
		expect(hexOf("ff8800")).toBe("#FF8800");
		expect(hexOf("#00aaFF")).toBe("#00AAFF");
		expect(hexOf("")).toBeNull();
		expect(hexOf("fff")).toBeNull();
	});
});

describe("levelTierRuns (Format_LevelTier)", () => {
	test("tier 0 has no stars", () => {
		expect(levelTierRuns(1)).toEqual([
			{ color: "#B0C3D9", text: "Lvl 1 " },
			{ color: "#FFFFFF", text: "| " },
		]);
		expect(levelTierRuns(26)[0]?.color).toBe("#5E98D9");
		expect(levelTierRuns(150)[0]).toEqual({
			color: "#EB4B4B",
			text: "Lvl 150 ",
		});
	});
	test("each 150 levels adds a star and restarts the number", () => {
		expect(levelTierRuns(151)[0]).toEqual({
			color: "#B0C3D9",
			text: "Lvl 1 ★",
		});
		expect(levelTierRuns(1200)[0]).toEqual({
			color: "#EB4B4B",
			text: "Lvl 150 ★★★★★★★",
		});
	});
	test("bronze, silver and gold bands", () => {
		expect(levelTierRuns(1201)[0]).toEqual({
			color: "#9F5538",
			text: "Lvl 1 ★",
		});
		expect(levelTierRuns(1700)[0]).toEqual({
			color: "#9F5538",
			text: "Lvl 100 ★★★★★",
		});
		expect(levelTierRuns(1701)[0]).toEqual({
			color: "#AFBDC3",
			text: "Lvl 1 ★",
		});
		expect(levelTierRuns(2700)[0]).toEqual({
			color: "#CCA917",
			text: "Lvl 100 ★★★★★",
		});
	});
	test("navy with gold stars, then the top band", () => {
		expect(levelTierRuns(2701)).toEqual([
			{ color: "#30405F", text: "Lvl 1 " },
			{ color: "#CCA917", text: "★" },
			{ color: "#FFFFFF", text: "| " },
		]);
		expect(text(levelTierRuns(3201))).toBe("Lvl 1 ★| ");
		expect(text(levelTierRuns(3650))).toBe("Lvl 50 ★★★★★| ");
		expect(levelTierRuns(3650)[2]?.color).toBe("#D5C68C");
	});
});

describe("prefixRuns (Format_Prefix)", () => {
	const player = { level: 1234, plus: true };
	test("None, Level and Titan+", () => {
		expect(prefixRuns(-1, player)).toEqual([]);
		expect(text(prefixRuns(2, player) ?? [])).toBe("Lvl 1,234 | ");
		expect(text(prefixRuns(21, player) ?? [])).toBe("Titan+ | ");
		expect(text(prefixRuns(21, { ...player, plus: false }) ?? [])).toBe(
			"I ♥ Titan+ | "
		);
	});
	test("a preview does not guess live stats, and Random is no prefix", () => {
		expect(prefixRuns(0, player)).toBeNull();
		expect(prefixRuns(3, player)).toBeNull();
	});
});

test("a rebirth puts the R mark in its own colour before the level", () => {
	expect(levelTierRuns(12, 3)).toEqual([
		{ color: "#B0C3D9", text: "Lvl " },
		{ color: "#D32CE6", text: "R3" },
		{ color: "#B0C3D9", text: " · 12 " },
		{ color: "#FFFFFF", text: "| " },
	]);
	expect(text(prefixRuns(2, { level: 12, plus: false, rebirths: 3 }))).toBe(
		"Lvl R3 · 12 | "
	);
	expect([1, 4, 5, 9, 10].map(rebirthColor)).toEqual([
		"#4B69FF",
		"#EB4B4B",
		"#E4AE39",
		"#E4AE39",
		"#FF8C1A",
	]);
});

describe("prefixes of a player's live data", () => {
	const facts: PrefixFacts = {
		contributor: false,
		country: { code2: "SG", code3: "SGP", name: "Singapore" },
		mayShow: () => false,
		own: { color: "#FFFFFF", text: "" },
		rank: { global: 1234, national: 5 },
		short: false,
		staffIcon: false,
		stats: {
			assists: 3,
			deaths: 4,
			dollars: 1500,
			gems: 7,
			kills: 10,
			robotAssists: 13,
			robotDeaths: 0,
			robotKills: 2_500_000,
			roundsWon: 11,
			xp: 1_234_567,
		},
		twitch: false,
		youtube: true,
	};
	const draw = (prefix: number, over: Partial<PrefixFacts> = {}) =>
		text(
			prefixRuns(prefix, {
				facts: { ...facts, ...over },
				level: 12,
				plus: false,
			})
		);

	test("every choice says what the game says", () => {
		const shown = Array.from({ length: 16 }, (_, i) => draw(i + 3));
		expect(shown).toEqual([
			"1,234,567 XP | ",
			"#1,234 | ",
			"#5 Singapore | ",
			"$1,500 | ",
			"7 Gems | ",
			"10 Kills | ",
			"3 Assists | ",
			"4 Deaths | ",
			"11 Rounds Won | ",
			"2.5 KDR | ",
			"2,500,000 Robot Kills | ",
			"13 Robot Assists | ",
			"0 Robot Deaths | ",
			"2500000.0 Robot KDR | ",
			"SG | ",
			"SGP | ",
		]);
		expect(draw(3, { short: true })).toBe("1.2M XP | ");
		expect(draw(6, { short: true })).toBe("$1.5K | ");
	});

	test("a role tag shows only for the role, else the fan text", () => {
		expect(draw(19)).toBe("YouTuber | ");
		expect(draw(20)).toBe("I ♥ Twitch | ");
		expect(draw(25)).toBe("I ♥ Developers | ");
		const mayShow = () => true;
		expect(draw(25, { mayShow })).toBe("Developer | ");
		expect(draw(22, { mayShow, staffIcon: true })).toBe("");
		// Undercover staff: no tag gives them away.
		expect(draw(23, { mayShow })).toBe("");
	});

	test("an earned text in its colour, the level tier without one", () => {
		const own = { color: "#CCA917", text: "#1 S3" };
		expect(
			prefixRuns(27, { facts: { ...facts, own }, level: 1, plus: false })
		).toEqual([
			{ color: "#CCA917", text: "#1 S3 " },
			{ color: "#FFFFFF", text: "| " },
		]);
		expect(draw(27)).toBe("Lvl 12 | ");
	});
});

test("a Titan+ colour paints a prefix, never a special tag", () => {
	const runs = [{ color: "#FFFFFF", text: "7 Gems | " }];
	expect(paintPrefix(7, runs, "#8CC152")[0]?.color).toBe("#8CC152");
	expect(paintPrefix(26, runs, "#8CC152")[0]?.color).toBe("#FFFFFF");
	expect(paintPrefix(7, runs, null)).toEqual(runs);
});
