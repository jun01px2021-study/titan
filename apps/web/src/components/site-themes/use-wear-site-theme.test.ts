/// <reference types="bun" />
import { describe, expect, test } from "bun:test";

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

	test("a visitor has none", () => {
		expect(showWornSiteTheme(null, "site-mann-co")).toBeNull();
	});
});
