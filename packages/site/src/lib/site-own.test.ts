// A member's own design on the whole website (#1947): the properties that
// packages/ui own.css and apps/web site-own.css read are the ones made here.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";

import { OWN_SITE_PREFIX } from "./accent";
import { ownSiteFonts, ownSiteStyle } from "./site-own";

const PALETTE = {
	button: "#ffc46b",
	card: "#1d2230",
	page: "#10131c",
	text: "#f2f4fa",
};
const DAY = {
	button: "#7a4300",
	card: "#ffffff",
	page: "#f4efe4",
	text: "#221a10",
};
const CARDS = {
	alpha: 40,
	blur: 12,
	border: 1,
	corners: 20,
	page: 60,
	shadow: 30,
	style: "glass",
} as const;
const css = [
	"../../../ui/src/styles/site-themes/own.css",
	"../../../../apps/web/src/site-own.css",
]
	.map((path) => readFileSync(new URL(path, import.meta.url), "utf8"))
	.join("\n")
	.replace(/var\(\s+/g, "var(");
/** Read without another value to fall back on. */
const NEEDED = /var\((--mine-(?:day|night)-[a-z]+)\)/g;

describe("own design on the website", () => {
	test("sets every colour the stylesheet needs", () => {
		const set = Object.keys(ownSiteStyle({ day: DAY, night: PALETTE }));
		const needed = new Set(
			[...css.matchAll(NEEDED)].map((match) => match[1] ?? "")
		);
		expect(needed.size).toBeGreaterThan(20);
		expect([...needed].filter((name) => !set.includes(name))).toEqual([]);
	});

	test("everything it can set is read, under a name of its own", () => {
		const extra = {
			bar: "#7a4300",
			border: "#7a4300",
			heading: "#7a4300",
			link: "#7a4300",
		};
		const font = { id: "bangers", size: 100, spacing: 0, weight: 400 };
		const set = Object.keys(
			ownSiteStyle({
				cards: CARDS,
				day: { ...DAY, ...extra },
				fonts: { head: font, text: font },
				night: { ...PALETTE, ...extra },
			})
		);
		for (const name of set) {
			expect(name.startsWith(OWN_SITE_PREFIX)).toBe(true);
			expect(css).toContain(`var(${name}`);
		}
	});

	test("the page never lets more through than text can take", () => {
		const sheet = (page: number) =>
			ownSiteStyle({
				cards: { ...CARDS, page },
				day: DAY,
				night: PALETTE,
			})["--mine-sheet"];
		expect([30, 90, 100].map(sheet)).toEqual(["85%", "90%", "100%"]);
	});

	test("loads each font once, and none for the site's own", () => {
		const font = { size: 100, spacing: 0, weight: 400 };
		const bangers = { ...font, id: "bangers" };
		expect(ownSiteFonts({})).toEqual([]);
		expect(
			ownSiteFonts({ fonts: { head: bangers, text: bangers } })
		).toHaveLength(1);
		expect(ownSiteFonts({ fonts: { text: { ...font, id: "site" } } })).toEqual(
			[]
		);
	});
});
