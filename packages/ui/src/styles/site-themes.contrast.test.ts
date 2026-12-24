/// <reference types="bun" />
// WCAG AA guard for the site themes (titantf/titan#1784, ./site-themes). Every
// theme is a full set of colours for light and for dark, so each pair the site
// draws is checked in both: text at 4.5:1, focus rings and charts at 3:1. A
// theme may move a state colour's lightness, never its meaning, and no theme
// may be a recolour of another.
import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";

type Lch = [number, number, number];

const DIR = new URL("./site-themes/", import.meta.url);
/** Not a theme: where the art goes. */
const PARTS = "parts.css";
/**
 * A member's own design: its colours are data, checked where they are made
 * (packages/site lib/site-own.test.ts).
 */
const OWN = "own.css";
const read = (name: string) => readFileSync(new URL(name, DIR), "utf8");

const files = readdirSync(DIR).filter((name) => name.endsWith(".css"));
const ids = files
	.filter((name) => name !== PARTS && name !== OWN)
	.map((name) => name.slice(0, -".css".length));
const index = readFileSync(
	new URL("./site-themes.css", import.meta.url),
	"utf8"
);
const parts = read(PARTS);

const COMMENT = /\/\*[\s\S]*?\*\//g;
const DECLARATION = /^\t--([\w-]+):\s*([\s\S]*?);$/gm;
const FRAMES = /site-theme-[a-z]+/g;
const MOVING_RULE = /[^{}]+\{\s*animation: [^}]+\}/g;
/** The art, the corners and the design's own properties. */
const NO_TOKEN = /^(?:mine|site)-|^radius$/;
const IMPORT = /@import "\.\/site-themes\/(.+?)";/g;

/** What a selector of a theme file sets, by name, comments left out. */
function blockOf(css: string, selector: string): Map<string, string> {
	const start = css.indexOf(`${selector} {`);
	if (start < 0) {
		throw new Error(`${selector} not found`);
	}
	const body = css
		.slice(css.indexOf("{", start) + 1, css.indexOf("\n}", start))
		.replace(COMMENT, "");
	const set = new Map<string, string>();
	for (const [, name, value] of body.matchAll(DECLARATION)) {
		set.set(name ?? "", value ?? "");
	}
	return set;
}

const themes = ids.map((id) => {
	const css = read(`${id}.css`);
	const mark = `[data-site-theme="${id}"]:not([data-staff-console])`;
	const light = blockOf(css, `:root${mark}`);
	const own = blockOf(css, `.dark${mark}`);
	// Dark sits on the same <html> as light, so what it leaves out is light's.
	return { css, dark: new Map([...light, ...own]), id, light, own };
});
const modes = themes.flatMap(({ dark, id, light }) => [
	{ name: `${id}, light`, set: light },
	{ name: `${id}, dark`, set: dark },
]);

const OKLCH = /^oklch\(([\d.]+) ([\d.]+) ([\d.]+)(?: \/ ([\d.]+)%)?\)$/;

function parsed(set: Map<string, string>, name: string) {
	const match = OKLCH.exec(set.get(name) ?? "");
	if (!match) {
		throw new Error(`--${name} is not an oklch() colour`);
	}
	const lch: Lch = [Number(match[1]), Number(match[2]), Number(match[3])];
	return { alpha: match[4] ? Number(match[4]) / 100 : 1, lch };
}

/** OKLCH to linear sRGB (clamped), as in globals.contrast.test.ts. */
function toLinear([l, c, h]: Lch): number[] {
	const a = c * Math.cos((h * Math.PI) / 180);
	const b = c * Math.sin((h * Math.PI) / 180);
	const l1 = (l + 0.396_337_777_4 * a + 0.215_803_757_3 * b) ** 3;
	const m1 = (l - 0.105_561_345_8 * a - 0.063_854_172_8 * b) ** 3;
	const s1 = (l - 0.089_484_177_5 * a - 1.291_485_548 * b) ** 3;
	return [
		4.076_741_662_1 * l1 - 3.307_711_591_3 * m1 + 0.230_969_929_2 * s1,
		-1.268_438_004_6 * l1 + 2.609_757_401_1 * m1 - 0.341_319_396_5 * s1,
		-0.004_196_086_3 * l1 - 0.703_418_614_7 * m1 + 1.707_614_701 * s1,
	].map((x) => Math.min(1, Math.max(0, x)));
}

const encode = (x: number) =>
	x <= 0.003_130_8 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055;
const decode = (x: number) =>
	x <= 0.040_45 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
const luminance = (lin: number[]) =>
	0.2126 * (lin[0] ?? 0) + 0.7152 * (lin[1] ?? 0) + 0.0722 * (lin[2] ?? 0);
const ratio = (a: number[], b: number[]) => {
	const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
	return ((hi ?? 0) + 0.05) / ((lo ?? 0) + 0.05);
};
/** `color` at `alpha` on `surface`, as the browser blends (sRGB space). */
const over = (color: number[], alpha: number, surface: number[]) =>
	color.map((x, i) =>
		decode(alpha * encode(x) + (1 - alpha) * encode(surface[i] ?? 0))
	);

const colour = (set: Map<string, string>, name: string) =>
	toLinear(parsed(set, name).lch);
/** A see-through token (`--tint`, an ink of the art) on one of the surfaces. */
function layer(set: Map<string, string>, name: string, surface: string) {
	const { alpha, lch } = parsed(set, name);
	return over(toLinear(lch), alpha, colour(set, surface));
}

/** What the plate is drawn with: its lines, its lights and their gleam. */
const PLATE = ["site-scene-ink", "site-lights-ink", "site-shine-ink"] as const;

/**
 * The page where an ink of the art lies on it: on the page alone, and where the
 * air (fog, glass, haze) moves behind it.
 */
function artOnPage(
	set: Map<string, string>,
	inks: readonly string[]
): number[][] {
	const add = (surface: number[], name: string) => {
		const { alpha, lch } = parsed(set, name);
		return over(toLinear(lch), alpha, surface);
	};
	const page = colour(set, "background");
	const grounds = set.has("site-air-ink")
		? [page, add(page, "site-air-ink")]
		: [page];
	const drawn = inks.filter((name) => set.has(name));
	return grounds.flatMap((ground) => [
		ground,
		...drawn.map((name) => add(ground, name)),
	]);
}

const PAGE = ["background", "card", "popover"] as const;
const SURFACES = [...PAGE, "secondary", "muted", "accent"] as const;
const MENU = ["sidebar", "sidebar-accent"] as const;

describe("site theme files", () => {
	test("every theme file is imported, the art's places last", () => {
		const names = [...index.matchAll(IMPORT)].map((match) => match[1] ?? "");
		expect([...names].sort()).toEqual([...files].sort());
		expect(names.at(-1)).toBe(PARTS);
	});

	test("every theme sets the same colours, in light and in dark", () => {
		const colours = (set: Map<string, string>) =>
			[...set.keys()]
				.filter((name) => !(name.startsWith("site-") || name === "radius"))
				.sort();
		const expected = colours(themes[0]?.light ?? new Map());
		expect(expected.length).toBeGreaterThan(30);
		for (const { light, own } of themes) {
			expect(colours(light)).toEqual(expected);
			expect(colours(own)).toEqual(expected);
		}
	});

	test("a member's own design sets those colours too, and the same rest", () => {
		const names = (set: Map<string, string> | undefined) =>
			[...(set?.keys() ?? [])].filter((name) => !NO_TOKEN.test(name)).sort();
		const css = read(OWN);
		const own = blockOf(
			css,
			':root[data-site-theme="own"]:not([data-staff-console])'
		);
		expect(names(own)).toEqual(names(themes[0]?.light));
		expect(css).not.toContain("animation:");
	});

	test("team colours, rarity and the hairline are not a theme's to set", () => {
		for (const { light, own } of themes) {
			for (const name of ["chart-2", "chart-3", "chart-4", "hairline"]) {
				expect(light.has(name) || own.has(name)).toBe(false);
			}
		}
	});

	test("only parts.css starts a motion, never in low performance mode", () => {
		for (const { css } of themes) {
			expect(css).not.toContain("animation:");
		}
		const started = parts.indexOf("prefers-reduced-motion: no-preference");
		expect(started).toBeGreaterThan(0);
		expect(parts.indexOf("animation:")).toBeGreaterThan(started);
		const rules = parts.match(MOVING_RULE) ?? [];
		expect(rules.length).toBe(5);
		for (const rule of rules) {
			expect(rule).toContain("[data-lite]");
			expect(rule).toContain("[data-quiet]");
			expect(rule).toContain("[data-staff-console]");
		}
	});

	test("every motion has its keyframes", () => {
		for (const { css, light } of themes) {
			for (const [name, value] of light) {
				const frames = name.endsWith("-motion") ? value.match(FRAMES) : [];
				for (const frame of frames ?? []) {
					expect(`${parts}${css}`).toContain(`@keyframes ${frame} {`);
				}
			}
		}
	});

	test("every property of the art is used", () => {
		for (const { css, id, light } of themes) {
			const unused = [...light.keys()].filter(
				(name) =>
					name.startsWith("site-") &&
					!`${parts}${css}`.includes(`var(--${name}`)
			);
			expect({ id, unused }).toEqual({ id, unused: [] });
		}
	});
});

for (const { name, set } of modes) {
	describe(name, () => {
		test("text and quiet text are AA on every surface", () => {
			for (const surface of [...SURFACES, ...MENU]) {
				for (const text of ["foreground", "muted-foreground"]) {
					const contrast = ratio(colour(set, text), colour(set, surface));
					expect(contrast).toBeGreaterThanOrEqual(4.5);
				}
			}
		});

		test("text is AA on the tints inside a surface", () => {
			for (const surface of PAGE) {
				for (const tint of ["tint", "tint-strong", "input"]) {
					const fill = layer(set, tint, surface);
					for (const text of ["foreground", "muted-foreground"]) {
						const contrast = ratio(colour(set, text), fill);
						expect(contrast).toBeGreaterThanOrEqual(4.5);
					}
				}
			}
		});

		test("the ink on each fill is AA", () => {
			for (const fill of ["primary", "brand", "sidebar-primary"]) {
				const ink = colour(set, `${fill}-foreground`);
				expect(ratio(ink, colour(set, fill))).toBeGreaterThanOrEqual(4.5);
			}
		});

		test("brand text is AA on the page, a card, a popover and muted", () => {
			for (const surface of [...PAGE, "muted", "sidebar"]) {
				const contrast = ratio(colour(set, "brand-text"), colour(set, surface));
				expect(contrast).toBeGreaterThanOrEqual(4.5);
			}
		});

		test("states are AA as text and on their own tints", () => {
			for (const state of ["destructive", "success", "warning"]) {
				const text = colour(set, state);
				for (const surface of PAGE) {
					const fill = colour(set, surface);
					for (const alpha of [0, 0.1, 0.2]) {
						const contrast = ratio(text, over(text, alpha, fill));
						expect(contrast).toBeGreaterThanOrEqual(4.5);
					}
				}
			}
		});

		test("a state keeps its hue: red, green and amber", () => {
			for (const [state, from, to] of [
				["destructive", 10, 40],
				["success", 135, 165],
				["warning", 55, 110],
			] as const) {
				const [, chroma, hue] = parsed(set, state).lch;
				expect(chroma).toBeGreaterThanOrEqual(0.09);
				expect(hue).toBeGreaterThanOrEqual(from);
				expect(hue).toBeLessThanOrEqual(to);
			}
		});

		test("the focus ring and the first chart line are 3:1", () => {
			for (const [line, surface] of [
				["ring", "background"],
				["ring", "card"],
				["ring", "popover"],
				["sidebar-ring", "sidebar"],
				["chart-1", "popover"],
				["chart-1", "card"],
			] as const) {
				const contrast = ratio(colour(set, line), colour(set, surface));
				expect(contrast).toBeGreaterThanOrEqual(3);
			}
		});

		test("text is AA where it crosses a line of the art", () => {
			for (const line of artOnPage(set, ["site-grid-ink-strong", ...PLATE])) {
				for (const text of ["foreground", "muted-foreground"]) {
					const contrast = ratio(colour(set, text), line);
					expect(contrast).toBeGreaterThanOrEqual(4.5);
				}
			}
		});

		test("text stays readable over the far layer: stars of 2px, cloud", () => {
			for (const dot of artOnPage(set, ["site-far-ink"])) {
				for (const text of ["foreground", "muted-foreground"]) {
					const contrast = ratio(colour(set, text), dot);
					expect(contrast).toBeGreaterThanOrEqual(3);
				}
			}
		});
	});
}

/** How far apart two colours look (OKLab distance). */
function distance(a: Lch, b: Lch): number {
	const lab = ([l, c, h]: Lch) => [
		l,
		c * Math.cos((h * Math.PI) / 180),
		c * Math.sin((h * Math.PI) / 180),
	];
	const [from, to] = [lab(a), lab(b)];
	return Math.hypot(...from.map((x, i) => x - (to[i] ?? 0)));
}

describe("no theme is a recolour of another", () => {
	for (const mode of ["light", "dark"] as const) {
		test(`${mode}: page, ink and brand together are far apart`, () => {
			for (const [i, one] of themes.entries()) {
				for (const other of themes.slice(i + 1)) {
					const apart = ["background", "foreground", "brand"]
						.map((name) =>
							distance(
								parsed(one[mode], name).lch,
								parsed(other[mode], name).lch
							)
						)
						.reduce((sum, part) => sum + part, 0);
					expect(apart).toBeGreaterThanOrEqual(0.12);
				}
			}
		});
	}

	test("the themes with full art share no drawing, corner or lettering", () => {
		const drawn = themes.filter(({ light }) => light.has("site-scene"));
		expect(drawn.length).toBeGreaterThanOrEqual(2);
		for (const name of [
			"radius",
			"site-card-art",
			"site-display-stretch",
			"site-paper",
			"site-rail-art",
			"site-scene",
			"site-skeleton-art",
			"site-title-mark",
		]) {
			const values = drawn.map(({ light }) => light.get(name));
			expect(values).not.toContain(undefined);
			expect(new Set(values).size).toBe(drawn.length);
		}
	});
});
