// A screen always fits a TF2 menu (./screen.ts, titantf/titan#1954).
import { describe, expect, test } from "bun:test";
import { PlayerMenuScreen } from "@hype/game-contract";

import { fitScreen, fitText, MENU_WIDTH } from "./screen";

/** What SourceMod draws: the title, the text, one page of rows and the keys. */
function drawn(screen: PlayerMenuScreen): number {
	const rows = screen.rows.map((row, i) =>
		Buffer.byteLength(`${i + 1}. ${row.text}\n${row.gap ? " \n" : ""}`)
	);
	const page = rows
		.sort((a, b) => b - a)
		.slice(0, 7)
		.reduce((sum, size) => sum + size, 0);
	const text = screen.text.replaceAll("\n\n", "\n \n");
	return (
		Buffer.byteLength(`${screen.title}\n \n${text}\n`) +
		page +
		Buffer.byteLength(" \n8. Back\n9. Next\n0. Exit\n")
	);
}

describe("fitScreen", () => {
	test("a long text and seven full rows stay under 511 bytes", () => {
		const screen = fitScreen(
			{
				rows: Array.from({ length: 12 }, (_, i) => ({
					gap: true,
					id: `r${i}`,
					kind: "page" as const,
					text: "ü".repeat(50),
				})),
				site: "/rules",
				text: ["First part ".repeat(30), "Second part ".repeat(30)],
				title: "A title that is much longer than a menu line can ever show",
			},
			""
		);
		expect(PlayerMenuScreen.safeParse(screen).success).toBe(true);
		expect(drawn(screen)).toBeLessThanOrEqual(511);
	});

	test("a text alone keeps its parts, empty ones are left out", () => {
		const { text } = fitScreen(
			{ rows: [], text: ["One.", "", "Two."], title: "Rules" },
			""
		);
		expect(text).toBe("One.\n\nTwo.");
	});

	test("a row that opens the website says so, whatever its length", () => {
		const { rows } = fitScreen(
			{
				rows: [
					{ id: "/forum", kind: "site", text: "Forum" },
					{ id: "/a", kind: "site", text: "A very long name of a page here" },
				],
				title: "Pages",
			},
			""
		);
		expect(rows[0]?.text).toBe("Forum (website)");
		expect(rows[1]?.text.endsWith(".. (website)")).toBe(true);
		expect(rows[1]?.text.length).toBeLessThanOrEqual(MENU_WIDTH);
	});

	test("an info row can not be picked, the others can", () => {
		const { rows } = fitScreen(
			{
				rows: [
					{ id: "", kind: "info", text: "Nothing yet" },
					{ id: "x", kind: "act", text: "Join" },
				],
				title: "Pages",
			},
			"p"
		);
		expect(rows.map(({ off }) => off)).toEqual([true, false]);
	});

	test("colour codes of names are taken out", () => {
		const { rows } = fitScreen(
			{
				rows: [{ id: "x", kind: "page", text: "{red}Up\u0001ward" }],
				title: "",
			},
			""
		);
		expect(rows[0]?.text).toBe("Upward");
	});
});

test("fitText cuts at the width and says that something is gone", () => {
	expect(fitText("Daily tasks", 32)).toBe("Daily tasks");
	expect(fitText("abcdefgh", 6)).toBe("abcd..");
});
