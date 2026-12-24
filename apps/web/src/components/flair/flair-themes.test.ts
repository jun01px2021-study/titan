// Every profile theme (#1616) is complete: its art is in public/themes, its
// colours are in the stylesheet, Titan Desktop knows where the art is, and its
// text reads by day and by night.
import { describe, expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { THEME_FLAIR } from "@hype/contracts/flair-catalog";

import { flairSlug } from "@/components/flair/flair-model";
import { launchArt } from "@/components/flair/living-launch";
import { LIVING_VIEWS } from "@/components/flair/living-scene";
import { layerFiles, THEME_LAYERS } from "@/components/flair/theme-scene";

const read = (path: string) =>
	readFileSync(new URL(path, import.meta.url), "utf8");
const looks = read("../../flair-theme-looks.css");
const desktop = read("../../../../desktop/src/flair-theme-art.css");
const inPublic = (path: string) =>
	existsSync(new URL(`../../../public${path}`, import.meta.url));

const SLUGS = THEME_FLAIR.map((theme) => flairSlug(theme.id));
const STILLS = [
	"day",
	"night",
	"day-phone",
	"night-phone",
	"banner-day",
	"banner-night",
	"plate-day",
	"plate-night",
	"backdrop-day",
	"backdrop-night",
	"thumb-day",
	"thumb-night",
	"frame",
];
/** The pieces with art, by class name. */
const PIECES = [
	".flair-frame--theme-",
	".flair-plate--theme-",
	".flair-backdrop--theme-",
	".flair-banner--theme-",
];
const ART_URL = /url\("([^"]+)"\)/g;
const SITE = "https://titan.tf";

const urls = (css: string) =>
	[...css.matchAll(ART_URL)].map((match) => match[1] ?? "");

/** The declarations of one rule of flair-theme-looks.css. */
function rule(selector: string): string {
	const start = looks.indexOf(`\n${selector} {`);
	if (start < 0) {
		throw new Error(`${selector} not found`);
	}
	return looks.slice(start, looks.indexOf("}", start));
}

function numberOf(css: string, name: string): number {
	const found = css.match(new RegExp(`--${name}: ([\\d.]+);`));
	if (!found) {
		throw new Error(`--${name} not found`);
	}
	return Number(found[1]);
}

type Oklch = readonly [l: number, c: number, h: number];

function colorOf(css: string, name: string): Oklch {
	const found = css.match(
		new RegExp(`--${name}: oklch\\(([\\d.]+) ([\\d.]+) ([\\d.]+)\\);`)
	);
	if (!found) {
		throw new Error(`--${name} not found`);
	}
	return [Number(found[1]), Number(found[2]), Number(found[3])];
}

/** Relative luminance of an OKLCH color, clamped to sRGB. */
function luminance([l, c, h]: Oklch): number {
	const a = c * Math.cos((h * Math.PI) / 180);
	const b = c * Math.sin((h * Math.PI) / 180);
	const x = (l + 0.396_337_777_4 * a + 0.215_803_757_3 * b) ** 3;
	const y = (l - 0.105_561_345_8 * a - 0.063_854_172_8 * b) ** 3;
	const z = (l - 0.089_484_177_5 * a - 1.291_485_548 * b) ** 3;
	const clamp = (value: number) => Math.min(1, Math.max(0, value));
	return (
		0.2126 *
			clamp(4.076_741_662_1 * x - 3.307_711_591_3 * y + 0.230_969_929_2 * z) +
		0.7152 *
			clamp(-1.268_438_004_6 * x + 2.609_757_401_1 * y - 0.341_319_396_5 * z) +
		0.0722 *
			clamp(-0.004_196_086_3 * x - 0.703_418_614_7 * y + 1.707_614_701 * z)
	);
}

function contrast(one: Oklch, two: Oklch): number {
	const a = luminance(one) + 0.05;
	const b = luminance(two) + 0.05;
	return Math.max(a, b) / Math.min(a, b);
}

describe("profile themes", () => {
	test.each(SLUGS)("%s has all its art", (slug) => {
		for (const still of STILLS) {
			expect([still, inPublic(`/themes/${slug}/${still}.webp`)]).toEqual([
				still,
				true,
			]);
		}
	});

	test("a theme that moves has layers for the page and the banner", () => {
		const moving = THEME_FLAIR.filter((theme) => theme.animated);
		expect(Object.keys(THEME_LAYERS).sort()).toEqual(
			moving.map((theme) => flairSlug(theme.id)).sort()
		);
		for (const [slug, { banner, page }] of Object.entries(THEME_LAYERS)) {
			const files = [
				...banner.map((layer) => layerFiles(slug, layer, true)),
				...page.map((layer) => layerFiles(slug, layer, false)),
			].flatMap(({ day, night }) => [day, night]);
			expect(files.filter((file) => !inPublic(file))).toEqual([]);
		}
	});

	test("every Mythic theme is a living scene (#1782)", () => {
		const mythic = THEME_FLAIR.filter((theme) => theme.quality === "Mythic");
		expect(Object.keys(LIVING_VIEWS).sort()).toEqual(
			mythic.map((theme) => flairSlug(theme.id)).sort()
		);
	});

	test("the rocket launch has its own pictures (#1782)", () => {
		const files = [true, false].flatMap((banner) =>
			[true, false].flatMap((night) => Object.values(launchArt(banner, night)))
		);
		expect(files.filter((file) => !inPublic(file))).toEqual([]);
	});

	test("the stylesheets name every piece and only art that exists", () => {
		for (const slug of SLUGS) {
			for (const piece of PIECES) {
				expect(looks).toContain(`\n${piece}${slug} {`);
				expect(desktop).toContain(`\n${piece}${slug} {`);
			}
			expect(looks).toContain(`\n.theme-thumb--${slug} {`);
		}
		expect(urls(looks).filter((url) => !inPublic(url))).toEqual([]);
		expect(
			urls(desktop).filter(
				(url) => !(url.startsWith(SITE) && inPublic(url.slice(SITE.length)))
			)
		).toEqual([]);
	});

	test.each(SLUGS)("%s: buttons, links and names read", (slug) => {
		// The lightness of the surfaces is that of flair-themes.css.
		for (const { mode, surfaces } of [
			{ mode: "", surfaces: [0.975, 0.945] },
			{ mode: ".dark ", surfaces: [0.17, 0.235, 0.28] },
		]) {
			const look = rule(`${mode}[data-profile-theme="${slug}"]`);
			const name = rule(`${mode}.flair-name--theme-${slug}`);
			const tint = numberOf(look, "pt-c");
			const hue = numberOf(look, "pt-h");
			for (const l of surfaces) {
				const surface = [l, tint, hue] as const;
				for (const text of [
					colorOf(look, "pt-primary"),
					colorOf(name, "pt-name-1"),
					colorOf(name, "pt-name-2"),
				]) {
					expect(contrast(text, surface)).toBeGreaterThanOrEqual(4.5);
				}
			}
			const onBrand = contrast(colorOf(look, "pt-brand"), [0.21, 0.02, 245]);
			expect(onBrand).toBeGreaterThanOrEqual(4.5);
		}
	});
});
