/// <reference types="bun" />
// One details block in three places (#1651): the stats in TF2's blue and red,
// and what can be done with the copy.
import { describe, expect, test } from "bun:test";
import type { ItemDetails, ItemWeapon } from "@hype/contracts/item-details";
import { renderToStaticMarkup } from "react-dom/server";

import { ItemDetailsBlock, WeaponStats } from "./item-details";

/** A stat's line, with the tone for a screen reader (#1884) before its text. */
const GOOD_LINE =
	/data-tone="good"><span(?:(?!data-tone).)*>\+50% damage bonus</;
const BAD_LINE =
	/data-tone="bad"><span(?:(?!data-tone).)*>20% slower firing speed</;

const WEAPON: ItemWeapon = {
	classType: 6,
	defindex: 15,
	fits: "Heavy primary",
	held: [{ text: "Max health 5,000 (450 against players)", tone: "good" }],
	slot: 0,
	source: "giant",
	stats: [
		{ text: "+50% damage bonus", tone: "good" },
		{ text: "20% slower firing speed", tone: "bad" },
	],
	tier: "exotic",
};

const DETAILS: ItemDetails = {
	collection: "Weapons",
	hold: null,
	level: 12,
	paint: null,
	season: null,
	titleSize: null,
	unusual: null,
	uses: [
		{ allowed: false, kind: "trade", note: "Equipped: unequip it first." },
		{ allowed: false, kind: "gift", note: "Equipped: unequip it first." },
		{ allowed: true, kind: "market", note: null },
	],
	weapon: WEAPON,
	wear: { left: 212, max: 400, name: "Field-Tested", percent: 53 },
};

for (const place of ["page", "popover", "window"] as const) {
	describe(`item details on the ${place}`, () => {
		test("shows every stat with its tone and where the weapon is from", () => {
			const html = renderToStaticMarkup(
				<WeaponStats place={place} weapon={DETAILS.weapon} />
			);
			expect(html).toMatch(GOOD_LINE);
			expect(html).toMatch(BAD_LINE);
			expect(html).toContain("Heavy primary. From a giant robot.");
		});

		test("shows what an Exotic gives while held, and nothing for Base", () => {
			const html = renderToStaticMarkup(
				<WeaponStats place={place} weapon={DETAILS.weapon} />
			);
			expect(html).toContain("While held (Exotic)");
			expect(html).toContain("Max health 5,000 (450 against players)");
			const base = renderToStaticMarkup(
				<WeaponStats
					place={place}
					weapon={{ ...WEAPON, held: [], tier: "base" }}
				/>
			);
			expect(base).not.toContain("While held");
		});

		test("says what can be done with the copy", () => {
			const html = renderToStaticMarkup(
				<ItemDetailsBlock details={DETAILS} place={place} />
			);
			expect(html.split('data-allowed="false"')).toHaveLength(3);
			expect(html).toContain("Field-Tested, 212 of 400");
			expect(html).not.toContain("data-hold");
		});

		test("says once that the copy is on hold, why and until when", () => {
			const text =
				"On hold until 24 Dec 2026, 18:00 UTC: items of a new account cannot be sold, traded or given for 3 days.";
			const html = renderToStaticMarkup(
				<ItemDetailsBlock
					details={{
						...DETAILS,
						hold: {
							reason: "account",
							text,
							until: "2026-12-24T18:00:00.000Z",
						},
						uses: [{ allowed: false, kind: "trade", note: text }],
					}}
					place={place}
				/>
			);
			expect(html).toContain('data-hold="account"');
			expect(html.split(text)).toHaveLength(2);
		});
	});
}

describe("a weapon with random stats (#1838)", () => {
	const ROLLED: ItemWeapon = {
		...WEAPON,
		held: [],
		rolls: [
			{
				quality: 0.6,
				range: "+5% to +20%",
				special: false,
				text: "+14% damage bonus",
				tone: "good",
			},
			{
				quality: 1,
				range: null,
				special: true,
				text: "Reveals cloaked spies",
				tone: "good",
			},
		],
		source: "find",
		stats: [
			{ text: "+14% damage bonus", tone: "good" },
			{ text: "Reveals cloaked spies", tone: "good" },
			{ text: "No random critical hits", tone: "bad" },
		],
	};

	for (const place of ["page", "popover", "window"] as const) {
		test(`says on the ${place} how good each roll is, and each stat once`, () => {
			const html = renderToStaticMarkup(
				<WeaponStats place={place} weapon={ROLLED} />
			);
			expect(html).toContain("60% roll, +5% to +20%");
			expect(html).toContain(">Special<");
			expect(html.split("+14% damage bonus")).toHaveLength(2);
			expect(html).toContain("No random critical hits");
			expect(html).toContain("Found while playing.");
		});
	}
});

test("gives each reason once, and none in the small hover card", () => {
	const times = (place: "popover" | "window") =>
		renderToStaticMarkup(
			<ItemDetailsBlock details={DETAILS} place={place} />
		).split("unequip it first").length - 1;
	expect(times("window")).toBe(1);
	expect(times("popover")).toBe(0);
});

test("shows nothing without details", () => {
	expect(
		renderToStaticMarkup(
			<>
				<WeaponStats place="page" weapon={null} />
				<ItemDetailsBlock details={null} place="page" />
			</>
		)
	).toBe("");
});
