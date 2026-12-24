import { describe, expect, test } from "bun:test";

import type { ThemePalette } from "./theme-look";
import { CARD_STYLES, type ThemeCards } from "./theme-parts";
import {
	contrastOf,
	groundsOf,
	inkOn,
	READABLE_CONTRAST,
	readablePalette,
	readableStops,
	siteColours,
	themeColours,
	VISIBLE_CONTRAST,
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
	const { heading = text, link = button } = palette;
	const pairs = [
		...[page, card, soft, strong].flatMap((ground) =>
			[text, quiet, button, heading, link].map(
				(colour) => [colour, ground] as const
			)
		),
		[onButton, button] as const,
	];
	return pairs
		.filter(([colour, ground]) => !reads(colour, ground))
		.map((pair) => pair.join(" on "));
}

describe("readableStops", () => {
	test("keeps a colour that reads and moves one that does not", () => {
		expect(readableStops(["#1d2230"], "day")).toEqual(["#1d2230"]);
		expect(readableStops(["#ffc46b"], "night")).toEqual(["#ffc46b"]);
		const [day = "", night = ""] = [
			...readableStops(["#ffc46b"], "day"),
			...readableStops(["#1d2230"], "night"),
		];
		expect(reads(day, "#ffffff")).toBe(true);
		expect(reads(night, "#000000")).toBe(true);
	});
});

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

describe("the colours on top (#1835)", () => {
	const steps = ["00", "44", "88", "cc", "ff"];
	const colours = steps.flatMap((r) => steps.map((g) => `#${r}${g}${r}`));
	const at = (i: number) => colours[i % colours.length] ?? "#000000";

	test("every mix ends up readable, and stays so", () => {
		for (let i = 0; i < colours.length * 4; i += 1) {
			for (const time of ["day", "night"] as const) {
				const picked: ThemePalette = {
					bar: at(i * 3),
					border: at(i * 5),
					button: at(i),
					card: at(i * 7),
					heading: at(i * 11 + 1),
					link: at(i * 13 + 2),
					page: at(i * 17 + 3),
					quiet: at(i * 19 + 4),
					text: at(i * 23 + 5),
				};
				const { palette } = readablePalette(picked, time);
				expect(unread(palette)).toEqual([]);
				expect(palette.border).toBe(picked.border);
				for (const ground of [palette.page, palette.card]) {
					expect(contrastOf(palette.bar ?? ground, ground)).toBeGreaterThan(
						VISIBLE_CONTRAST - 0.001
					);
				}
				expect(readablePalette(palette, time).fixed).toEqual([]);
			}
		}
	});

	test("one that is left out stays out, one that reads stays as it is", () => {
		expect(Object.keys(readablePalette(NIGHT, "night").palette)).toHaveLength(
			4
		);
		const quiet = "#a9b2c6";
		expect(themeColours({ ...NIGHT, quiet }).quiet).toBe(quiet);
		expect(readablePalette({ ...NIGHT, quiet }, "night").fixed).toEqual([]);
	});

	test("says which one was corrected", () => {
		const { fixed } = readablePalette({ ...DAY, link: "#ffee88" }, "day");
		expect(fixed).toEqual(["link"]);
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

describe("a page that lets the scene through", () => {
	const CLEAR: ThemeCards = {
		alpha: 0,
		blur: 0,
		border: 1,
		corners: 16,
		page: 30,
		shadow: 0,
		style: "solid",
	};
	const cases = CARD_STYLES.flatMap((style) =>
		[["day", DAY] as const, ["night", NIGHT] as const].map(
			([time, palette]) => ({
				cards: { ...CLEAR, style },
				palette,
				time,
			})
		)
	);

	test("its text reads on the lightest and the darkest scene", () => {
		const hard = cases.flatMap(({ cards, palette: picked, time }) => {
			const { palette } = readablePalette(picked, time, cards);
			const grounds = groundsOf(palette, time, cards);
			const { button, quiet, text } = themeColours(palette, grounds);
			return grounds.flatMap((ground) =>
				[button, quiet, text]
					.filter((colour) => !reads(colour, ground))
					.map((colour) => `${cards.style} ${time}: ${colour} on ${ground}`)
			);
		});
		expect(hard).toEqual([]);
	});

	test("changes nothing for plain cards or a solid page", () => {
		const solid = { ...CLEAR, alpha: 100, page: 100 };
		expect(readablePalette(NIGHT, "night", solid)).toEqual(
			readablePalette(NIGHT, "night")
		);
		expect(groundsOf(DAY, "day")).toEqual([DAY.page, DAY.card]);
	});
});

describe("a design on the whole website (#1947)", () => {
	/** The darkest day page and the lightest night page there can be. */
	const EDGES = {
		day: { ...DAY, button: "#ffff00", card: "#777777", page: "#888888" },
		night: { ...NIGHT, button: "#202020", card: "#999999", page: "#888888" },
	};

	for (const [name, palettes] of [
		["a usual one", { day: DAY, night: NIGHT }],
		["one at the edge", EDGES],
	] as const) {
		test(`${name}: text and states read on every surface`, () => {
			for (const time of ["day", "night"] as const) {
				const colours = siteColours(palettes[time], time, 85);
				const { button, card, page, quiet, soft, strong, text } = colours;
				for (const ground of [page, card, soft, strong]) {
					for (const colour of [
						text,
						quiet,
						button,
						colours.destructive,
						colours.success,
						colours.warning,
					]) {
						expect(
							contrastOf(colour, ground),
							`${colour} on ${ground} by ${time}`
						).toBeGreaterThanOrEqual(READABLE_CONTRAST);
					}
				}
				expect(contrastOf(colours.onButton, button)).toBeGreaterThanOrEqual(
					READABLE_CONTRAST
				);
			}
		});
	}

	test("a usual design keeps its colours and the site's states", () => {
		expect(siteColours(NIGHT, "night", 100)).toMatchObject({
			...NIGHT,
			destructive: "#ff9c98",
			success: "#5cd07c",
			warning: "#f4c352",
		});
	});
});
