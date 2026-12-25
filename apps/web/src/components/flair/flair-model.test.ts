import { describe, expect, test } from "bun:test";

import {
	bannerClass,
	drawsFlair,
	flairSlug,
	isAnimated,
	isThemed,
	nameplateClass,
	nameStyleClass,
	othersOffRule,
	ownerAttr,
	safeSteamId,
	tryOn,
	wornDesign,
	wornFlair,
	wornId,
	wornTheme,
} from "@/components/flair/flair-model";

const ME = "76561198000000001";
const OTHER = "76561198000000002";

describe("flair model", () => {
	test("wornFlair keeps known ids of the right kind, null when empty", () => {
		expect(wornFlair(null)).toBeNull();
		expect(wornFlair({})).toBeNull();
		expect(wornFlair({ hat: "frame-ring" })).toBeNull();
		expect(wornFlair({ frame: "frame-ring", hat: "hat-nope" })).toEqual({
			frame: "frame-ring",
		});
	});

	test("wornId refuses an id in the wrong slot", () => {
		expect(wornId({ hat: "hat-crown" }, "hat")).toBe("hat-crown");
		expect(wornId({ frame: "hat-crown" }, "frame")).toBeUndefined();
		expect(wornId(undefined, "hat")).toBeUndefined();
	});

	test("a theme leaves the pieces to their own slots (#1850)", () => {
		const themed = {
			banner: "banner-dots",
			effect: "effect-confetti",
			frame: "frame-ring",
			hat: "hat-crown",
			theme: "theme-titan",
		};
		expect(wornTheme(themed)).toBe("theme-titan");
		expect(wornId(themed, "frame")).toBe("frame-ring");
		expect(wornId(themed, "banner")).toBe("banner-dots");
		expect(wornId(themed, "nameStyle")).toBeUndefined();
		expect(wornId(themed, "hat")).toBe("hat-crown");
		// Its effect is the moving part of its own scene.
		expect(wornId(themed, "effect")).toBeUndefined();
		const swapped = { ...themed, themeOver: ["effect" as const] };
		expect(wornId(swapped, "effect")).toBe("effect-confetti");
		// A piece of one theme goes with another theme, or with none.
		const mixed = { frame: "frame-theme-mvm", theme: "theme-titan" };
		expect(wornId(mixed, "frame")).toBe("frame-theme-mvm");
		expect(wornId({ frame: "frame-theme-mvm" }, "frame")).toBe(
			"frame-theme-mvm"
		);
		expect(wornTheme({ theme: "hat-crown" })).toBeUndefined();
	});

	test("a member's own design draws the pieces it names, and no others", () => {
		const palette = {
			button: "#ffc46b",
			card: "#1d2230",
			page: "#10131c",
			text: "#f2f4fa",
		};
		const own = {
			id: "design",
			look: {
				day: palette,
				motion: "snow" as const,
				night: palette,
				pieces: { frame: "frame-ring" },
				scene: { id: "2fort", kind: "ready" as const },
			},
		};
		const worn = {
			banner: "banner-dots",
			frame: "frame-ember",
			hat: "hat-crown",
			own,
			theme: "theme-own",
		};
		expect(wornFlair(worn)).toEqual(worn);
		expect(wornDesign(worn)).toBe(own);
		expect([isThemed(worn), isThemed({ theme: "theme-mvm" })]).toEqual([
			true,
			true,
		]);
		expect(isThemed({ frame: "frame-ring" })).toBe(false);
		expect(wornTheme(worn)).toBeUndefined();
		expect(wornId(worn, "frame")).toBe("frame-ring");
		expect(wornId(worn, "banner")).toBeUndefined();
		expect(wornId(worn, "hat")).toBe("hat-crown");
		const swapped = { ...worn, themeOver: ["banner" as const] };
		expect(wornId(swapped, "banner")).toBe("banner-dots");
	});

	test("class names come from the id without its prefix", () => {
		expect(flairSlug("frame-ember")).toBe("ember");
		expect(flairSlug("plain")).toBe("plain");
		expect(nameStyleClass("name-mono")).toBe("flair-name flair-name--mono");
		expect(nameStyleClass(undefined)).toBe("");
		expect(nameplateClass("plate-slate")).toBe(
			"flair-plate flair-plate--slate"
		);
		expect(nameplateClass("plate-scan")).toBe(
			"flair-plate flair-plate--scan flair-anim"
		);
		expect(bannerClass("banner-dots")).toBe("flair-banner flair-banner--dots");
		expect(isAnimated("frame-spectrum")).toBe(true);
		expect(isAnimated("frame-ring")).toBe(false);
	});

	test("only a SteamID64 reaches the stylesheet", () => {
		expect(safeSteamId(ME)).toBe(ME);
		expect(safeSteamId("1]{}x")).toBe("");
		expect(safeSteamId(null)).toBe("");
		expect(ownerAttr(ME)).toBe(`u${ME}`);
		expect(ownerAttr("not an id")).toBe("u");
	});

	test("the off rule spares the viewer's own flair", () => {
		const rule = othersOffRule(ME);
		expect(rule).toContain(`:not([data-flair-owner=u${ME}])`);
		expect(rule).toContain("html[data-flair-others=off]");
		expect(rule).toContain("[data-flair-under]{display:block!important}");
		// A name style of their own (#1630) glows with a filter.
		expect(rule).toContain("filter:none");
		expect(othersOffRule("x</style>")).not.toContain("</style>");
		expect(othersOffRule(null)).not.toContain(":not(");
	});

	test("drawsFlair follows the same rule as the CSS", () => {
		expect(drawsFlair(OTHER, ME, true)).toBe(true);
		expect(drawsFlair(OTHER, ME, false)).toBe(false);
		expect(drawsFlair(ME, ME, false)).toBe(true);
		expect(drawsFlair(ME, null, false)).toBe(false);
	});

	test("tryOn swaps one kind for the preview", () => {
		const worn = { frame: "frame-ring", hat: "hat-party" };
		expect(tryOn(worn, undefined)).toBe(worn);
		expect(tryOn(worn, { id: "hat-crown", kind: "hat" })).toEqual({
			frame: "frame-ring",
			hat: "hat-crown",
		});
		expect(tryOn(worn, { id: null, kind: "frame" })).toEqual({
			hat: "hat-party",
		});
	});

	test("a site theme goes on beside the rest of the look (#1784)", () => {
		const worn = { hat: "hat-party", theme: "theme-mvm" };
		expect(tryOn(worn, { id: "site-mann-co", kind: "siteTheme" })).toEqual({
			...worn,
			siteTheme: "site-mann-co",
		});
	});

	test("trying a theme on, off, or a piece on top of it", () => {
		const worn = { frame: "frame-ring" };
		const themed = { frame: "frame-ring", theme: "theme-mvm" };
		expect(tryOn(worn, { id: "theme-mvm", kind: "theme" })).toEqual(themed);
		expect(tryOn(themed, { id: null, kind: "theme" })).toEqual(worn);
		expect(tryOn(themed, { id: "frame-ember", kind: "frame" })).toEqual({
			frame: "frame-ember",
			theme: "theme-mvm",
		});
		expect(tryOn(themed, { id: "effect-confetti", kind: "effect" })).toEqual({
			...themed,
			effect: "effect-confetti",
			themeOver: ["effect"],
		});
	});
});
