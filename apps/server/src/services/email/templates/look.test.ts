/// <reference types="bun" />
// How a mail looks where the inbox works against it: pages it darkens by
// itself, pictures it blocks, and head styles it drops (then two stat tiles
// stay side by side on a phone).
import { describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { join } from "node:path";

import type { EmailKind } from "../types";
import { type StatRow, statSize, stats, statTable } from "./blocks";
import { EMAIL_KINDS, renderEmail } from "./index";
import { birthdayGift, hero } from "./media";
import { SAMPLE_CONTEXT, SAMPLE_DATA } from "./samples";
import { COLORS, DARK, LOCKUP } from "./tokens";

const PUBLIC = join(import.meta.dir, "../../../../../web/public");

/** The number size of each stat tile. */
const STAT_FONT =
	/class="t-ink t-num t-stat[^"]*" style="[^"]*font-size:(\d+)/g;

/** Every img tag of a mail. */
const IMG = /<img [^>]*>/g;

const NO_WRAP = "white-space:nowrap;";

const render = (kind: EmailKind) =>
	renderEmail(kind, SAMPLE_DATA[kind], SAMPLE_CONTEXT).html;

const cell = (value: string, extra: Partial<StatRow> = {}): StatRow => ({
	label: "XP",
	value,
	...extra,
});

const sizes = (html: string) =>
	[...html.matchAll(STAT_FONT)].map((match) => Number(match[1]));

/** The img tags with this alt text. */
const imgs = (html: string, alt: string) =>
	(html.match(IMG) ?? []).filter((tag) => tag.includes(`alt="${alt}"`));

describe("logo on a page the inbox darkens itself", () => {
	test("the light logo has its own white plate, and the file is there", () => {
		const { pathname } = new URL(LOCKUP.light);
		expect(pathname).toBe("/email/titan-lockup-plate.png");
		expect(existsSync(join(PUBLIC, pathname))).toBe(true);
	});

	for (const kind of EMAIL_KINDS) {
		test(`${kind} uses it, never the see-through ink logo`, () => {
			const html = render(kind);
			expect(html).toContain(`class="t-light-only" src="${LOCKUP.light}"`);
			expect(html).not.toContain("titan-lockup-ink.png");
		});
	}
});

describe("alt text while pictures are blocked", () => {
	test("both logos write titan.tf in the ink of their theme", () => {
		const logos = imgs(render("receipt"), "titan.tf");
		expect(logos).toHaveLength(2);
		expect(logos[0]).toContain("font-size:20px;line-height:41px;");
		expect(logos[0]).toContain(`color:${COLORS.ink};`);
		expect(logos[1]).toContain("font-size:20px;line-height:41px;");
		expect(logos[1]).toContain(`color:${DARK.ink};`);
	});

	test("the wide picture's text has our size and muted color", () => {
		const { html } = hero({
			alt: "The winter map",
			height: 300,
			src: "/email/birthday-hero-2026.png",
		});
		const tags = imgs(html, "The winter map");
		expect(tags.length).toBeGreaterThan(0);
		for (const tag of tags) {
			expect(tag).toContain('class="t-muted"');
			expect(tag).toContain("font-size:16px;line-height:24px;");
		}
	});

	test("the hat's text is not lost in its cell with no text size", () => {
		const { html } = birthdayGift({
			hatAlt: "Confetti Cone",
			hatName: "Confetti Cone (2026)",
			pictureUrl: "/email/birthday-hero-2026.png",
		});
		const [tag] = imgs(html, "Confetti Cone");
		expect(tag).toContain('class="t-muted"');
		expect(tag).toContain("font-size:13px;line-height:18px;");
	});
});

describe("stat numbers stay whole and inside their tile", () => {
	test("the longest value sets the size, from 32 down to 18 px", () => {
		expect(statSize([])).toBe(32);
		expect(statSize([cell("1,312")])).toBe(32);
		expect(statSize([cell("24,500")])).toBe(28);
		expect(statSize([cell("42 h"), cell("$482.50")])).toBe(24);
		expect(statSize([cell("1,224,500")])).toBe(18);
		expect(statSize([cell("719 h 59 min")])).toBe(18);
	});

	test("all tiles of one grid share one size", () => {
		const { html } = stats([cell("7"), cell("24,500"), cell("$482.50")]);
		expect(sizes(html)).toEqual([24, 24, 24]);
	});

	test("only a grid with a long value gets the smaller desktop size", () => {
		expect(stats([cell("1,224,500")]).html).not.toContain("t-stat-l");
		const { html } = stats([cell("7"), cell("12,224,500")]);
		expect(html.match(/ t-stat-l"/g)).toHaveLength(2);
		expect(render("monthly-recap")).toContain(
			"@media (min-width:600px){.t-stat{font-size:32px !important;line-height:36px !important;}.t-stat-l{font-size:26px !important;line-height:30px !important;}}"
		);
	});

	test("an icon is part of the number's line, so the line may wrap", () => {
		const { html } = stats([
			cell("$12,482.50", { icon: "https://titan.tf/coin.png" }),
		]);
		expect(html).toContain('vertical-align:-3px;"> $12,482.50</p>');
		expect(html).not.toContain(NO_WRAP);
	});
});

describe("label and value rows on a phone", () => {
	test("a long label may wrap, its rank may not", () => {
		const { html } = statTable([
			cell("#10,412", {
				label: "South Georgia and the South Sandwich Islands",
			}),
		]);
		expect(html.split(NO_WRAP)).toHaveLength(2);
		expect(html.indexOf(NO_WRAP)).toBeGreaterThan(
			html.indexOf("Sandwich Islands")
		);
	});

	test("a short label stays on one line beside a long value", () => {
		const { html } = statTable([
			cell("TITAN | Slender Fortress 2 | Singapore", { label: "Most played" }),
		]);
		expect(html.split(NO_WRAP)).toHaveLength(2);
		expect(html.indexOf(NO_WRAP)).toBeLessThan(html.indexOf("Most played"));
	});
});
