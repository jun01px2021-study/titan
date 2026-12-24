/// <reference types="bun" />
import { describe, expect, test } from "bun:test";
import type { OwnTheme } from "@hype/contracts/theme-look";

import type { Me } from "@/lib/types";
import { showWornSiteTheme } from "./use-wear-site-theme";

describe("a site theme on the viewer (#1784)", () => {
	const me = { flair: { hat: "hat-party" }, plus: true } as unknown as Me;

	test("goes on and off, and the rest of the look stays", () => {
		const themed = showWornSiteTheme(me, "site-mann-co");
		expect(themed?.flair).toEqual({
			hat: "hat-party",
			siteTheme: "site-mann-co",
		});
		expect(showWornSiteTheme(themed, null)?.flair).toEqual({
			hat: "hat-party",
		});
	});

	test("a design of the player's own goes on, and off with its colors (#1947)", () => {
		const own = { id: "design-1", look: {} } as unknown as OwnTheme;
		const themed = showWornSiteTheme(me, own);
		expect(themed?.flair).toEqual({
			hat: "hat-party",
			siteOwn: own,
			siteTheme: "site-own",
		});
		expect(showWornSiteTheme(themed, "site-mann-co")?.flair).toEqual({
			hat: "hat-party",
			siteTheme: "site-mann-co",
		});
		expect(showWornSiteTheme(themed, null)?.flair).toEqual({
			hat: "hat-party",
		});
	});

	test("a visitor has none", () => {
		expect(showWornSiteTheme(null, "site-mann-co")).toBeNull();
	});
});
