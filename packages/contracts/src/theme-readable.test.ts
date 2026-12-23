import { describe, expect, test } from "bun:test";

import type { ThemePalette } from "./theme-look";
import {
	contrastOf,
	inkOn,
	READABLE_CONTRAST,
	readablePalette,
	themeColours,
} from "./theme-readable";

const NIGHT: ThemePalette = {
	button: "#ffc46b",
	card: "#1d2230",
	page: "#10131c",
	text: "#f2f4fa",
};
const DAY: ThemePalette = {
	button: "#7a4300",
	card: "#ffffff",
	page: "#f4efe4",
	text: "#221a10",
};

const reads = (colour: string, ground: string): boolean =>
	contrastOf(colour, ground) >= READABLE_CONTRAST;

/** Every text on every ground it is drawn on. */
function unread(palette: ThemePalette): string[] {
	const { button, card, onButton, page, quiet, soft, strong, text } =
		themeColours(palette);
	const pairs = [
		...[page, card, soft, strong].flatMap((ground) =>
			[text, quiet, button].map((colour) => [colour, ground] as const)
		),
		[onButton, button] as const,
	];
	return pairs
		.filter(([colour, ground]) => !reads(colour, ground))
		.map((pair) => pair.join(" on "));
}

describe("readablePalette", () => {
	test("leaves colours alone that can be read", () => {
		expect(readablePalette(NIGHT, "night")).toEqual({
			fixed: [],
			palette: NIGHT,
		});
		expect(readablePalette(DAY, "day")).toEqual({ fixed: [], palette: DAY });
	});

	test("moves only the text when only the text is hard to read", () => {
		const { fixed, palette } = readablePalette(
			{ ...NIGHT, text: "#2a2f3d" },
			"night"
		);
		expect(fixed).toEqual(["text"]);
		expect(unread(palette)).toEqual([]);
	});

	test("keeps the page light by day and dark by night", () => {
		const { palette: day } = readablePalette(NIGHT, "day");
		const { palette: night } = readablePalette(DAY, "night");
		expect(inkOn(day.page)).toBe("#000000");
		expect(inkOn(day.card)).toBe("#000000");
		expect(inkOn(night.page)).toBe("#ffffff");
		expect(inkOn(night.card)).toBe("#ffffff");
		expect([...unread(day), ...unread(night)]).toEqual([]);
	});

	test("every mix of colours ends up readable, and stays so", () => {
		const steps = ["00", "55", "80", "aa", "ff"];
		const colours = steps.flatMap((r) =>
			steps.map((g, i) => `#${r}${g}${steps[(i * 2) % steps.length]}`)
		);
		for (const [i, page] of colours.entries()) {
			for (const [j, card] of colours.entries()) {
				for (const time of ["day", "night"] as const) {
					const { palette } = readablePalette(
						{
							button: colours[(i * 3 + j) % colours.length] ?? page,
							card,
							page,
							text: colours[(i + j * 7) % colours.length] ?? page,
						},
						time
					);
					expect(unread(palette)).toEqual([]);
					expect(readablePalette(palette, time).fixed).toEqual([]);
				}
			}
		}
	});
});

test("quiet text is nearer to the page than the text", () => {
	const { quiet } = themeColours(NIGHT);
	expect(contrastOf(quiet, NIGHT.page)).toBeLessThan(
		contrastOf(NIGHT.text, NIGHT.page)
	);
});

test("ink on a colour is black or white, whichever reads", () => {
	expect(inkOn("#ffc46b")).toBe("#000000");
	expect(inkOn("#10131c")).toBe("#ffffff");
});
