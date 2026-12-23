// Profile themes (#1616): what a theme brings, what stays the player's own,
// and how putting pieces on and off works while one is worn.
import { describe, expect, test } from "bun:test";
import { flairLoadoutSchema } from "./flair";
import {
	cleanLoadout,
	FLAIR_KINDS,
	type FlairLoadout,
	findFlairItem,
	flairOfKind,
	flairTradeable,
	shownFlair,
	THEME_COVERS,
	THEME_FLAIR,
	themeHides,
	themeOfPiece,
	themePieceId,
	wearFlair,
} from "./flair-catalog";

const OWN: FlairLoadout = {
	backdrop: "backdrop-dusk",
	banner: "banner-dots",
	effect: "effect-snow",
	frame: "frame-ring",
	hat: "hat-party",
	nameStyle: "name-sunrise",
	nameplate: "plate-slate",
};

describe("profile themes", () => {
	test("the first set: 7 for sale, 5 of them animated, over 4 qualities", () => {
		expect(flairOfKind("theme")).toEqual([...THEME_FLAIR]);
		expect(THEME_FLAIR).toHaveLength(7);
		expect(THEME_FLAIR.filter((i) => i.animated)).toHaveLength(5);
		expect(new Set(THEME_FLAIR.map((i) => i.quality)).size).toBe(4);
		expect(new Set(THEME_FLAIR.map((i) => i.name)).size).toBe(7);
		for (const theme of THEME_FLAIR) {
			expect(theme.id).toStartWith("theme-");
			expect(flairTradeable(theme)).toBe(true);
		}
	});

	test("a matching piece belongs to its theme and is no item of its own", () => {
		for (const theme of THEME_FLAIR) {
			for (const kind of THEME_COVERS) {
				const piece = themePieceId(theme.id, kind);
				if (kind === "effect") {
					expect(piece).toBeUndefined();
					continue;
				}
				expect(piece).toEndWith(`-${theme.id}`);
				expect(themeOfPiece(piece ?? "", kind)).toBe(theme);
				expect(themeOfPiece(piece ?? "", "hat")).toBeUndefined();
				expect(findFlairItem(piece ?? "")).toBeUndefined();
				expect(cleanLoadout({ [kind]: piece })).toEqual({});
			}
			expect(themePieceId(theme.id, "hat")).toBeUndefined();
			expect(themePieceId(theme.id, "badge")).toBeUndefined();
		}
		expect(themeOfPiece("frame-ring", "frame")).toBeUndefined();
	});

	test("a theme goes on over the player's look and comes off to it", () => {
		const themed = wearFlair(OWN, "theme", "theme-titan");
		expect(themed).toEqual({ ...OWN, theme: "theme-titan" });
		for (const kind of FLAIR_KINDS) {
			expect(themeHides(themed, kind)).toBe(
				THEME_COVERS.some((cover) => cover === kind)
			);
			expect(themeHides(OWN, kind)).toBe(false);
		}
		expect(shownFlair(themed)).toEqual({
			hat: "hat-party",
			theme: "theme-titan",
		});
		expect(shownFlair(OWN)).toEqual(OWN);
		expect(wearFlair(themed, "theme", null)).toEqual(OWN);
	});

	test("a piece worn after the theme sits on top, until it is taken off", () => {
		const themed = wearFlair(OWN, "theme", "theme-mvm");
		const swapped = wearFlair(themed, "frame", "frame-double");
		expect(swapped).toEqual({
			...OWN,
			frame: "frame-double",
			theme: "theme-mvm",
			themeOver: ["frame"],
		});
		expect(themeHides(swapped, "frame")).toBe(false);
		expect(shownFlair(swapped)).toEqual({
			frame: "frame-double",
			hat: "hat-party",
			theme: "theme-mvm",
			themeOver: ["frame"],
		});
		// Off again: the theme's own frame is back, and the piece stays stored.
		const back = wearFlair(swapped, "frame", null);
		expect(back).toEqual({
			...OWN,
			frame: "frame-double",
			theme: "theme-mvm",
		});
		// Another theme starts whole; no theme leaves no trace.
		expect(
			wearFlair(swapped, "theme", "theme-vault").themeOver
		).toBeUndefined();
		expect(wearFlair(swapped, "theme", null)).toEqual({
			...OWN,
			frame: "frame-double",
		});
	});

	test("hats and medals are worn as always, and so is all without a theme", () => {
		const themed = wearFlair({}, "theme", "theme-vault");
		expect(wearFlair(themed, "hat", "hat-party")).toEqual({
			hat: "hat-party",
			theme: "theme-vault",
		});
		expect(wearFlair(OWN, "frame", null).frame).toBeUndefined();
		expect(wearFlair({}, "frame", "frame-ring")).toEqual({
			frame: "frame-ring",
		});
	});

	test("cleanLoadout keeps only swaps that mean something", () => {
		expect(
			cleanLoadout({
				frame: "frame-ring",
				hat: "hat-party",
				theme: "theme-titan",
				themeOver: ["frame", "frame", "hat", "banner", "nope", 4],
			})
		).toEqual({
			frame: "frame-ring",
			hat: "hat-party",
			theme: "theme-titan",
			themeOver: ["frame"],
		});
		expect(cleanLoadout({ frame: "frame-ring", themeOver: ["frame"] })).toEqual(
			{ frame: "frame-ring" }
		);
		expect(cleanLoadout({ theme: "theme-titan", themeOver: "x" })).toEqual({
			theme: "theme-titan",
		});
		expect(cleanLoadout({ theme: "theme-gone" })).toEqual({});
	});

	test("the API's loadout keeps the theme and its swaps", () => {
		const sent = wearFlair(
			wearFlair(OWN, "theme", "theme-titan"),
			"banner",
			"banner-sea"
		);
		expect(flairLoadoutSchema.parse(sent)).toEqual(sent);
	});
});
