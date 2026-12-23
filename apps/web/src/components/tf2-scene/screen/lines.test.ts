import { describe, expect, test } from "bun:test";

import {
	chatNameRuns,
	fakeItemRuns,
	formatNumber,
	hexOf,
	hudColor,
	levelBar,
	levelHudLines,
	levelTierRuns,
	prefixRuns,
	progression,
	sayLineRuns,
	targetHudLines,
} from "./lines";

const text = (runs: { text: string }[]) => runs.map((run) => run.text).join("");

describe("formatNumber", () => {
	test("puts commas between thousands", () => {
		expect(formatNumber(0)).toBe("0");
		expect(formatNumber(999)).toBe("999");
		expect(formatNumber(1000)).toBe("1,000");
		expect(formatNumber(1_234_567)).toBe("1,234,567");
		expect(formatNumber(-20_000)).toBe("-20,000");
	});
});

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
	test("live-stat and random prefixes are not guessed", () => {
		expect(prefixRuns(0, player)).toBeNull();
		expect(prefixRuns(3, player)).toBeNull();
	});
});

describe("chat line", () => {
	const player = {
		customTag: "Pyro Main",
		customTagColor: "ff8800",
		level: 5,
		name: "Ann",
		plus: true,
		prefix: 1,
		team: "red" as const,
	};
	test("prefix, heart, tag without brackets, name in team colour", () => {
		expect(chatNameRuns(player)).toEqual([
			{ color: "#B0C3D9", text: "Lvl 5 " },
			{ color: "#FFFFFF", text: "| " },
			{ color: "#EF4293", text: "❤" },
			{ color: "#FF8800", text: "Pyro Main " },
			{ color: "#B8383B", text: "Ann" },
		]);
	});
	test("a Titan+ prefix colour paints the prefix, never a special tag", () => {
		const painted = { ...player, prefixColor: "8cc152" };
		expect(chatNameRuns(painted).slice(0, 2)).toEqual([
			{ color: "#8CC152", text: "Lvl 5 " },
			{ color: "#8CC152", text: "| " },
		]);
		expect(chatNameRuns({ ...painted, plus: false })[0]?.color).toBe("#B0C3D9");
		expect(chatNameRuns({ ...painted, prefix: 21 })[0]?.color).toBe("#EF4293");
	});
	test("an unset tag colour is white; BLU name colour", () => {
		const runs = chatNameRuns({
			...player,
			customTagColor: "",
			prefix: -1,
			team: "blu",
		});
		expect(runs[1]).toEqual({ color: "#FFFFFF", text: "Pyro Main " });
		expect(runs[2]).toEqual({ color: "#5885A2", text: "Ann" });
	});
	test("say line ends with a white divider and message", () => {
		const runs = sayLineRuns({ ...player, prefix: -1 }, "gg");
		expect(text(runs)).toBe("❤Pyro Main Ann : gg");
		expect(runs.at(-1)).toEqual({ color: "#FFFFFF", text: "gg" });
	});
});

describe("HUD", () => {
	test("target HUD lines", () => {
		expect(targetHudLines({ level: 1500, plus: true, status: " hi " })).toEqual(
			["Level 1,500 Titan+", "hi"]
		);
		expect(targetHudLines({ level: 3, plus: false, status: "" })).toEqual([
			"Level 3 Titan",
		]);
	});
	test("HUD colour needs Titan+ and a colour", () => {
		expect(hudColor(true, "00ff00")).toBe("#00FF00");
		expect(hudColor(true, "")).toBe("#FFFFFF");
		expect(hudColor(false, "00ff00")).toBe("#FFFFFF");
	});
	test("progression (Hud_Progression)", () => {
		expect(progression(4200)).toEqual({ current: 200, span: 1000 });
		expect(progression(25_000)).toEqual({ current: 0, span: 1000 });
		expect(progression(66_000)).toEqual({ current: 1000, span: 20_000 });
	});
	test("level bar always fills its first cell", () => {
		expect(levelBar("0", 0)).toBe(`0 ▬${"  ".repeat(9)}`);
		expect(levelBar("500", 50)).toBe(`500 ${"▬".repeat(6)}${"  ".repeat(4)}`);
	});
	test("level HUD modes", () => {
		const base = { level: 5, percent: false, plus: true, score: 4250 };
		expect(levelHudLines({ ...base, mode: 1 })).toEqual([
			"Level 5 Titan+",
			`250 ▬▬▬${"  ".repeat(7)} 1,000`,
		]);
		expect(levelHudLines({ ...base, mode: 2, percent: true })).toEqual([
			"Level 5 Titan+",
			"250/1,000 (25.0%)",
		]);
		expect(levelHudLines({ ...base, mode: 4 })).toEqual(["250/1,000"]);
		expect(levelHudLines({ ...base, mode: 5 })).toEqual(["Level 5 Titan+"]);
		expect(levelHudLines({ ...base, mode: 0 })).toEqual([]);
	});
});

test("fake item line (fakeitem.sp)", () => {
	expect(
		fakeItemRuns({
			item: "Team Captain",
			method: "has unboxed:",
			name: "Ann",
			qualityColor: "#8650AC",
			team: "blu",
		})
	).toEqual([
		{ color: "#99CCFF", text: "Ann" },
		{ color: "#FBECCB", text: " has unboxed: " },
		{ color: "#8650AC", text: "Team Captain" },
	]);
});
