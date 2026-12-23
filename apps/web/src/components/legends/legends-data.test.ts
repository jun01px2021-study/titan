import { describe, expect, test } from "bun:test";

import { CHAPTERS, LEGENDS, PATCH_NOTES } from "./legends-data";
import { MORE } from "./legends-more-data";

const FUTURE_PROMISE = /\b(soon|coming|not yet|later|comes next)\b/i;

const FESTIVE = /festive|santa hat/i;

/** Every chapter and note of the page. */
const PAGE_COPY = JSON.stringify([CHAPTERS, PATCH_NOTES]);

const WINTER = CHAPTERS.find((c) => c.id === "winter");

describe("update page copy", () => {
	// The old update banners still fly on the fortress in the hero scene.
	test("banners take turns between the teams, oldest first", () => {
		LEGENDS.forEach((l, i) => {
			expect(l.team).toBe(i % 2 === 0 ? "red" : "blu");
		});
		const years = LEGENDS.map((l) => l.year);
		expect([...years].sort()).toEqual(years);
	});

	test("copy keeps the house rules: no em dashes", () => {
		const text = JSON.stringify([LEGENDS, CHAPTERS, PATCH_NOTES, MORE]);
		expect(text.includes(String.fromCodePoint(0x20_14))).toBe(false);
	});

	test("copy tells what players have today, never what comes later", () => {
		expect(PAGE_COPY).not.toMatch(FUTURE_PROMISE);
	});

	test("the winter chapter is about the snow, with no festive counter (#1628)", () => {
		expect(PAGE_COPY).not.toMatch(FESTIVE);
		expect(WINTER?.body).toContain("Snow falls on Titan");
		expect(WINTER?.points).toEqual(["Snow on the site, with an off switch"]);
		expect(WINTER?.statusNote).toBe("Snow is falling now.");
		// The page the snow switch is on, not the first settings page (#1525).
		expect(WINTER?.cta.href).toBe("/settings/customization");
	});

	test("and more: one tile per page, each a site path", () => {
		expect(new Set(MORE.map((m) => m.href)).size).toBe(MORE.length);
		for (const m of MORE) {
			expect(m.href.startsWith("/")).toBe(true);
			expect(m.line.length).toBeGreaterThan(0);
		}
		expect(JSON.stringify(MORE)).not.toMatch(FUTURE_PROMISE);
	});

	test("chapters: unique ids, numerals in order after the legends (I)", () => {
		expect(new Set(CHAPTERS.map((c) => c.id)).size).toBe(CHAPTERS.length);
		const numerals = ["II", "III", "IV", "V", "VI", "VII", "VIII", "IX"];
		CHAPTERS.forEach((c, i) => {
			expect(c.numeral).toBe(numerals[i] ?? "");
			expect(c.statusNote.length).toBeGreaterThan(0);
		});
	});
});
