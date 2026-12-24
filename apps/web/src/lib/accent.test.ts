/// <reference types="bun" />

import { describe, expect, test } from "bun:test";
import { SITE_THEMES } from "@hype/contracts/site-themes";

import {
	DEFAULT_LOOK,
	ingameLook,
	lookAttributes,
	parseLook,
	serializeLook,
} from "@/lib/accent";

describe("low performance mode (#1646)", () => {
	test("is Auto by default, off until the device is slow", () => {
		expect(DEFAULT_LOOK.lite).toBe("auto");
		expect(serializeLook(DEFAULT_LOOK)).not.toContain("lite");
		expect(lookAttributes(DEFAULT_LOOK)["data-lite"]).toBeUndefined();
	});

	test("Auto that found a slow device, On and Off round-trip", () => {
		for (const [change, on] of [
			[{ lite: "auto", liteAuto: true }, true],
			[{ lite: "on" }, true],
			[{ lite: "off" }, false],
		] as const) {
			const look = { ...DEFAULT_LOOK, ...change };
			expect(parseLook(serializeLook(look))).toEqual(look);
			expect(lookAttributes(look)["data-lite"]).toBe(on ? "" : undefined);
		}
	});
});

describe("the game's panel (#1852)", () => {
	const lite = (choice: "auto" | "off" | "on") =>
		lookAttributes(ingameLook({ ...DEFAULT_LOOK, lite: choice }))["data-lite"];

	test("is in low performance mode unless the player turned it off", () => {
		expect(lite("auto")).toBe("");
		expect(lite("on")).toBe("");
		expect(lite("off")).toBeUndefined();
	});
});

describe("site theme (#1784)", () => {
	test("is none by default and sets no attribute", () => {
		expect(DEFAULT_LOOK.siteTheme).toBeNull();
		expect(lookAttributes(DEFAULT_LOOK)["data-site-theme"]).toBeUndefined();
		expect(serializeLook(DEFAULT_LOOK)).not.toContain("site");
	});

	test("is on <html> and in the cookie while it is worn", () => {
		const look = { ...DEFAULT_LOOK, siteTheme: "mann-co" } as const;
		expect(lookAttributes(look)["data-site-theme"]).toBe("mann-co");
		expect(serializeLook(look)).toContain("site=mann-co");
	});

	test("a cookie wears a launched theme and no other", () => {
		for (const { id, launched } of SITE_THEMES) {
			expect(parseLook(`accent=red&site=${id}`).siteTheme).toBe(
				launched ? id : null
			);
		}
		expect(parseLook("accent=red&site=nonsense").siteTheme).toBeNull();
	});
});

describe("an own design on the website (#1947)", () => {
	test("is on <html>, and never in the cookie", () => {
		const look = { ...DEFAULT_LOOK, siteTheme: "own" } as const;
		expect(lookAttributes(look)["data-site-theme"]).toBe("own");
		expect(serializeLook(look)).not.toContain("site");
		expect(parseLook("accent=red&site=own").siteTheme).toBeNull();
	});
});

describe("full width look", () => {
	test("is off by default and sets no attribute", () => {
		expect(DEFAULT_LOOK.fullWidth).toBe(false);
		expect(lookAttributes(DEFAULT_LOOK)["data-full-width"]).toBeUndefined();
		expect(serializeLook(DEFAULT_LOOK)).not.toContain("full");
	});

	test("round-trips through the cookie and marks <html>", () => {
		const look = { ...DEFAULT_LOOK, fullWidth: true };
		const cookie = serializeLook(look);
		expect(cookie).toContain("full=1");
		expect(parseLook(cookie)).toEqual(look);
		expect(lookAttributes(look)["data-full-width"]).toBe("");
	});

	test("the menu beside the page round-trips and marks <html>", () => {
		expect(lookAttributes(DEFAULT_LOOK)["data-nav-dock"]).toBeUndefined();
		expect(serializeLook(DEFAULT_LOOK)).not.toContain("dock");
		const look = { ...DEFAULT_LOOK, navDock: true };
		expect(parseLook(serializeLook(look))).toEqual(look);
		expect(lookAttributes(look)["data-nav-dock"]).toBe("");
	});

	test("an old boxed cookie falls back to the default width", () => {
		const look = parseLook("accent=red&boxed=1");
		expect(look.fullWidth).toBe(false);
		expect(look.accent).toBe("red");
		expect(lookAttributes(look)).not.toHaveProperty("data-boxed");
	});
});
