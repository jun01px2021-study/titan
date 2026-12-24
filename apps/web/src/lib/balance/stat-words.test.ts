import { expect, test } from "bun:test";
import { balanceBase } from "@hype/contracts/balance/base";
import {
	BALANCE_LIST_IDS,
	BAN,
	isTextList,
	LINE_TEXT,
} from "@hype/contracts/balance/lists";

import { changeLine, statLine, statLines, statWords } from "./stat-words";

test("every stat of every list has words, not the game's own name", () => {
	const lists = BALANCE_LIST_IDS.filter((list) => !isTextList(list));
	const raw = lists
		.flatMap((list) =>
			balanceBase(list).flatMap(({ attributes }) =>
				attributes.filter((row) => statWords(row).startsWith(`${row.name}:`))
			)
		)
		.map(({ name }) => name);
	expect([...new Set(raw)]).toEqual([]);
});

test("a stat says its value the way TF2 does", () => {
	expect(statWords({ name: "damage bonus", value: "1.5" })).toBe(
		"+50% damage bonus"
	);
	expect(statWords({ name: "Unknown stat", value: "2" })).toBe(
		"Unknown stat: 2"
	);
});

test("good and bad are the game's, also of what TF2 hides", () => {
	const tone = (name: string, value: string) => statLine({ name, value }).tone;
	expect(tone("Reload time decreased", "0.8")).toBe("good");
	expect(tone("damage penalty", "0.8")).toBe("bad");
	expect(tone("damage bonus HIDDEN", "1.5")).toBe("good");
	expect(tone("damage bonus HIDDEN", "1")).toBe("plain");
	expect(tone("Unknown stat", "2")).toBe("plain");
	expect(statLine(BAN).tone).toBe("plain");
});

test("a number TF2 leaves out of its sentence is still said", () => {
	expect(statLine({ name: "air dash count", value: "10" })).toEqual({
		text: "10 extra air jumps",
		tone: "good",
	});
});

test("a weapon's stats are good, then bad, then neutral", () => {
	const lines = statLines([
		{ name: "Unknown stat", value: "2" },
		{ name: "damage penalty", value: "0.8" },
		{ name: "fire rate bonus", value: "0.5" },
	]);
	expect(lines.map(({ tone }) => tone)).toEqual(["good", "bad", "plain"]);
});

test("a ban is a word, not a number", () => {
	const { name, value } = BAN;
	expect(statWords(BAN)).toBe("Banned");
	expect(changeLine({ after: value, before: null, name })).toBe("banned");
	expect(changeLine({ after: null, before: value, name })).toBe(
		"allowed again"
	);
});

test("a subtitle is its text, in one row", () => {
	expect(statWords({ name: LINE_TEXT, value: "Get to\nthe gate!" })).toBe(
		"Get to the gate!"
	);
	const change = { after: "New\ntext", before: "Old", name: LINE_TEXT };
	expect(changeLine(change)).toBe("New text");
});

test("a change says the old and the new value", () => {
	const line = changeLine({ after: "2", before: "1.5", name: "damage bonus" });
	expect(line).toContain("50%");
	expect(line).toContain("100%");
});
