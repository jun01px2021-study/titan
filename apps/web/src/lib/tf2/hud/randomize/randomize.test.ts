import { describe, expect, test } from "bun:test";
import {
	type FontSource,
	HUD_PRESETS,
	type HudLayout,
	hudLayoutSchema,
} from "@hype/tf-hud";

import { contrastRatio } from "@/lib/contrast";
import { makeDice } from "@/lib/randomize/dice";

import {
	elementStyle,
	emptyLayout,
	panelStyle,
	setPlacement,
	setVisible,
} from "@/lib/tf2/hud/layout";
import { GAME, gamePanels, on } from "./deal";
import { HUD_PARTS, type HudPart, MOODS, type Mood, rollHud } from "./index";
import { onPlate, overGame, PLAIN_TONE, TEXT_CONTRAST, toneFor } from "./ink";
import { PALETTES } from "./palettes";
import { ARRANGEMENTS } from "./positions";
import { clashesOf, worse } from "./room";
import { TEST_DEFAULTS } from "./test-defaults";

const PARTS: readonly HudPart[] = HUD_PARTS.map(({ id }) => id);
const TAN = "#ebe2ca";
const TAN_DARK = "#756b5e";
/** A bar or a warning colour is no text: it has to stand off the map only. */
const MARK = 2.3;

/** A clash of something that Positions places. */
const PLACED_KEY =
	/\b(ammo|bowCharge|chat|demoCharge|health|itemMeter|metal|uber)\b/;

const starts = HUD_PRESETS.map(({ id, layout }) => [id, layout] as const);

function roll(
	seed: number,
	{
		keep = [],
		layout = emptyLayout(),
		mood = "any",
		parts = PARTS,
	}: {
		keep?: readonly HudPart[];
		layout?: HudLayout;
		mood?: Mood;
		parts?: readonly HudPart[];
	} = {}
) {
	return rollHud({
		defaults: TEST_DEFAULTS,
		dice: makeDice(seed),
		keep,
		layout,
		mood,
		parts,
	});
}

function rolled(seed: number, options?: Parameters<typeof roll>[1]): HudLayout {
	const found = roll(seed, options);
	if (!found) {
		throw new Error(`Seed ${seed} rolled nothing`);
	}
	return found.layout;
}

/** What each text of the game HUD is written on, and cannot be read there. */
function unreadable(layout: HudLayout): string[] {
	const { colours } = layout.theme;
	const numbers = colours.numbers ?? TAN;
	const text = colours.text ?? TAN;
	const style = (element: string, part: string) =>
		panelStyle(layout, on(element, part));
	const panels = gamePanels(layout, TEST_DEFAULTS);
	const plate = (element: string, part = "bg") => {
		const panel = panels
			.find(({ def }) => def.id === element)
			?.parts.find(({ def }) => def.id === part);
		return panel?.shown ? (panel.style?.colour ?? PLAIN_TONE) : undefined;
	};
	const reads = (ink: string, tone: string | undefined) =>
		tone ? onPlate(ink, tone) >= TEXT_CONTRAST : overGame(ink);
	const written: [string, string, string | undefined][] = [
		["health", style("health", "value")?.colour ?? numbers, undefined],
		...["clip", "noClip", "reserve"].map(
			(part): [string, string, string | undefined] => [
				part,
				style("ammo", part)?.colour ?? numbers,
				plate("ammo"),
			]
		),
		["metal", style("metal", "value")?.colour ?? numbers, plate("metal")],
		["uber", style("uber", "label")?.colour ?? text, plate("uber")],
		[
			"itemMeter",
			style("itemMeter", "label")?.colour ?? text,
			plate("itemMeter"),
		],
		["flags", numbers, plate("flags", "leftBg")],
		["flags", numbers, plate("flags", "rightBg")],
	];
	const marks = [
		colours.healthBuffed,
		colours.healthLow,
		colours.ammoLow,
		colours.uberCharged,
		panelStyle(layout, on("crosshair"))?.colour,
	];
	const feed = elementStyle(layout, GAME, "killfeed")?.settings ?? {};
	const rows: [unknown, unknown][] = [
		[feed.blue, feed.background],
		[feed.red, feed.background],
		[feed.blue, feed.localBackground],
		[feed.red, feed.localBackground],
		[feed.icon, feed.background],
		[feed.localText, feed.localBackground],
	];
	const hits = elementStyle(layout, GAME, "damage")?.settings ?? {};
	return [
		...written.filter(([, ink, tone]) => !reads(ink, tone)).map(([id]) => id),
		...marks
			.filter((ink) => !(ink && overGame(ink, MARK)))
			.map((ink) => `mark ${ink}`),
		...rows
			.filter(
				([ink, paper]) =>
					contrastRatio(String(ink), String(paper)) < TEXT_CONTRAST
			)
			.map(([ink, paper]) => `kill feed ${ink} on ${paper}`),
		...[hits.damage, hits.heal]
			.filter((ink) => !overGame(String(ink)))
			.map((ink) => `damage ${ink}`),
	];
}

/** Everything that keeps a layout from being a good HUD. */
function faults(layout: HudLayout): string[] {
	const checked = hudLayoutSchema.safeParse(layout);
	const clashes = clashesOf(layout, TEST_DEFAULTS);
	return [
		...(checked.success ? [] : [checked.error.message]),
		...(worse(clashes, []) > 0 ? clashes.keys() : []),
		...unreadable(layout),
	];
}

/** Where the parts are; a mark's place comes with its glyph. */
const spots = (layout: HudLayout) =>
	Object.fromEntries(
		Object.entries(layout.screens.game?.elements ?? {})
			.filter(([id]) => id !== "crosshair" && id !== "hitmarker")
			.map(([id, { placement }]) => [id, [placement?.x, placement?.y]] as const)
			.filter(([, [x, y]]) => x || y)
	);

/** An element's parts, its numbers in the colour the theme gives them. */
function shown(layout: HudLayout, id: string, numbers: string[], tf2 = TAN) {
	const parts = { ...elementStyle(layout, GAME, id)?.parts };
	for (const part of numbers) {
		const { numbers: theme = tf2 } = layout.theme.colours;
		parts[part] = { colour: theme, ...parts[part] };
	}
	return parts;
}

/** The parts whose numbers and warnings are in the theme's colours. */
const SHOWN: Partial<Record<HudPart, (layout: HudLayout) => unknown>> = {
	ammo: (layout) => [
		shown(layout, "ammo", ["clip", "noClip", "reserve"]),
		layout.theme.colours.ammoLow,
	],
	health: (layout) => [
		shown(layout, "health", ["value"], TAN_DARK),
		layout.theme.colours.healthBuffed,
		layout.theme.colours.healthLow,
	],
	meters: (layout) => [
		shown(layout, "metal", ["value"]),
		elementStyle(layout, GAME, "uber")?.parts,
		elementStyle(layout, GAME, "itemMeter")?.parts,
		layout.theme.colours.uberCharged,
	],
};

/** What belongs to each part, to see that a roll leaves it alone. */
const OWN: Readonly<Record<HudPart, (layout: HudLayout) => unknown>> = {
	ammo: (layout) => elementStyle(layout, GAME, "ammo")?.parts,
	colours: ({ theme }) => theme.colours,
	crosshair: (layout) => elementStyle(layout, GAME, "crosshair"),
	damage: (layout) => [
		elementStyle(layout, GAME, "damage"),
		elementStyle(layout, GAME, "hitmarker"),
		layout.toggles.hitmarker,
	],
	fonts: ({ theme }) => theme.fonts,
	health: (layout) => elementStyle(layout, GAME, "health")?.parts,
	killfeed: (layout) => elementStyle(layout, GAME, "killfeed"),
	meters: (layout) =>
		["uber", "metal", "itemMeter"].map(
			(id) => elementStyle(layout, GAME, id)?.parts
		),
	positions: spots,
};

/** The parts whose fields a roll of this one may also paint or rewrite. */
const REACHES: Partial<Record<HudPart, readonly HudPart[]>> = {
	colours: ["ammo", "health", "meters"],
	fonts: ["ammo", "damage", "health", "killfeed", "meters"],
	// A number that lights up needs a colour to light up in.
	health: ["colours"],
};

const upload = (id: string): FontSource => ({
	file: `${id}.ttf`,
	id,
	kind: "upload",
});

describe("the colour sets", () => {
	test.each(PALETTES.map((palette) => [palette.name, palette] as const))(
		"%s reads over the game and on TF2's plates",
		(_name, palette) => {
			const { accent, buffed, hit, heal, low, numbers, text, tone, uber } =
				palette;
			for (const ink of [numbers, text, hit, heal]) {
				expect(overGame(ink)).toBe(true);
			}
			for (const ink of [accent, buffed, low, uber]) {
				expect(overGame(ink, MARK)).toBe(true);
			}
			expect(toneFor(tone, [numbers, low])).toBeDefined();
			expect(toneFor(tone, [text, uber])).toBeDefined();
			expect(toneFor(PLAIN_TONE, [numbers])).toBeDefined();
		}
	);

	test("every mood has a choice", () => {
		for (const { id } of MOODS.slice(1)) {
			const some = PALETTES.filter(({ moods }) => moods.includes(id));
			expect(some.length).toBeGreaterThan(2);
		}
	});
});

describe("a whole roll", () => {
	test.each(starts)("from %s fits and reads, 200 times", (_id, layout) => {
		for (let seed = 0; seed < 200; seed += 1) {
			expect({ faults: faults(rolled(seed, { layout })), seed }).toEqual({
				faults: [],
				seed,
			});
		}
	});

	test("deals every arrangement, colour set and mood", () => {
		const places = new Map<string | undefined, number>();
		const palettes = new Set<string>();
		for (let seed = 0; seed < 300; seed += 1) {
			const found = roll(seed);
			places.set(found?.place, (places.get(found?.place) ?? 0) + 1);
			palettes.add(found?.palette ?? "");
		}
		expect(places.size).toBe(ARRANGEMENTS.length);
		expect(Math.min(...places.values())).toBeGreaterThan(20);
		expect(palettes.size).toBe(PALETTES.length);
		for (const { id } of MOODS.slice(1)) {
			for (let seed = 0; seed < 20; seed += 1) {
				const name = roll(seed, { mood: id })?.palette;
				const palette = PALETTES.find((entry) => entry.name === name);
				expect(palette?.moods).toContain(id);
			}
		}
	});

	test("is the same for the same seed, and leaves its layout alone", () => {
		const layout = Object.freeze(emptyLayout());
		expect(roll(7, { layout })).toEqual(roll(7, { layout }));
		expect(layout).toEqual(emptyLayout());
	});

	test("rolls on from a roll", () => {
		let layout = emptyLayout();
		for (let seed = 0; seed < 100; seed += 1) {
			const next = rolled(seed, { layout });
			expect(next.theme.colours).not.toEqual(layout.theme.colours);
			expect(faults(next)).toEqual([]);
			layout = next;
		}
	});
});

describe("one part", () => {
	test.each(PARTS)("%s changes itself and nothing else", (part) => {
		const allowed = [part, ...(REACHES[part] ?? [])];
		const others = PARTS.filter((id) => !allowed.includes(id));
		for (const [id, layout] of starts) {
			const before = clashesOf(layout, TEST_DEFAULTS);
			const own = clashesOf(emptyLayout(), TEST_DEFAULTS);
			for (let seed = 0; seed < 40; seed += 1) {
				const next = rolled(seed, { layout, parts: [part] });
				expect(hudLayoutSchema.safeParse(next).success).toBe(true);
				expect([id, OWN[part](next)]).not.toEqual([id, OWN[part](layout)]);
				for (const other of others) {
					expect([other, OWN[other](next)]).toEqual([
						other,
						OWN[other](layout),
					]);
				}
				const now = clashesOf(next, TEST_DEFAULTS);
				if (part === "positions") {
					expect([...now.keys()].filter((key) => PLACED_KEY.test(key))).toEqual(
						[]
					);
				}
				expect(worse(now, [before, own])).toBe(0);
			}
		}
	});
});

describe("a locked part", () => {
	test.each(PARTS)("%s stays as it was", (part) => {
		for (const [, start] of starts) {
			for (let seed = 0; seed < 40; seed += 1) {
				const layout = rolled(seed, { layout: start });
				const next = rolled(seed + 1000, { keep: [part], layout });
				const own = SHOWN[part] ?? OWN[part];
				expect(own(next)).toEqual(own(layout));
				expect(unreadable(next)).toEqual([]);
				expect(hudLayoutSchema.safeParse(next).success).toBe(true);
			}
		}
	});

	test("is not rolled even when it is asked for", () => {
		expect(roll(1, { keep: PARTS })).toBeNull();
		expect(roll(1, { keep: ["ammo"], parts: ["ammo"] })).toBeNull();
	});

	test("health on TF2's cross keeps the colours it can be read in", () => {
		for (let seed = 0; seed < 40; seed += 1) {
			const next = rolled(seed, { keep: ["health"] });
			expect(panelStyle(next, on("health", "value"))).toEqual({
				colour: TAN_DARK,
			});
			expect(next.theme.colours.healthLow).toBeUndefined();
			expect(next.theme.colours.healthBuffed).toBeUndefined();
		}
	});
});

describe("the maker's own things", () => {
	const start: HudLayout = {
		...emptyLayout("My HUD"),
		fonts: ["one", "two", "three", "four", "five", "six", "seven"].map(upload),
		ratio: "4x3",
		screens: {
			game: {
				elements: {
					health: { parts: { value: { font: { font: "seven", size: 20 } } } },
					voice: { visible: false },
				},
			},
			scores: { elements: { scoreboard: { placement: { wide: 500 } } } },
		},
		theme: { colours: {}, fonts: { numbers: "one" } },
		toggles: {
			hitmarker: false,
			minmode: false,
			streamer: true,
			transparent: true,
		},
	};

	test("stay through a hundred rolls", () => {
		let layout = start;
		for (let seed = 0; seed < 100; seed += 1) {
			layout = rolled(seed, { layout });
			expect(layout.name).toBe("My HUD");
			expect(layout.ratio).toBe("4x3");
			expect(layout.toggles).toMatchObject({
				minmode: false,
				streamer: true,
				transparent: true,
			});
			expect(layout.screens.scores).toEqual(start.screens.scores);
			expect(elementStyle(layout, GAME, "voice")).toEqual({ visible: false });
			expect(layout.fonts).toEqual(expect.arrayContaining(start.fonts));
			expect(layout.theme.fonts.numbers).toBe("one");
			const health = panelStyle(layout, on("health", "value"));
			expect(health?.font?.font).toBe("seven");
			expect(faults(layout)).toEqual([]);
		}
	});

	test("a full list of own fonts leaves nothing to roll for Fonts", () => {
		const layout: HudLayout = {
			...start,
			theme: {
				colours: {},
				fonts: { numbers: "one", small: "two", text: "three" },
			},
		};
		expect(roll(1, { layout, parts: ["fonts"] })).toBeNull();
	});
});

describe("the room check", () => {
	test("sees parts on each other and off the screen", () => {
		const onAmmo = setPlacement(emptyLayout(), on("health"), {
			x: { align: "end", offset: 180 },
		});
		expect(
			clashesOf(onAmmo, TEST_DEFAULTS).get("ammo + health")
		).toBeGreaterThan(100);
		const away = setPlacement(emptyLayout(), on("health"), {
			x: { align: "start", offset: 700 },
		});
		const found = clashesOf(away, TEST_DEFAULTS);
		expect(found.get("health off screen")).toBeGreaterThan(100);
		const hidden = setVisible(onAmmo, on("ammo"), false);
		expect(clashesOf(hidden, TEST_DEFAULTS).has("ammo + health")).toBe(false);
	});
});
