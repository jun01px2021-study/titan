/// <reference types="bun" />
// Trying a site theme on (#1784): the page shows it, the look and the cookie
// never do, and the worn one comes back.
import { afterAll, beforeEach, describe, expect, test } from "bun:test";

import { applyLook, readLook, showSiteTheme } from "@/hooks/use-look";
import { DEFAULT_LOOK } from "@/lib/accent";

const DATA_NAME = /^data-|-([a-z])/g;
const attributes = new Map<string, string>();
const page = {
	cookie: "",
	documentElement: {
		get dataset() {
			return Object.fromEntries(
				[...attributes].map(([name, value]) => [
					name.replace(DATA_NAME, (_all, letter?: string) =>
						letter ? letter.toUpperCase() : ""
					),
					value,
				])
			);
		},
		removeAttribute: (name: string) => attributes.delete(name),
		setAttribute: (name: string, value: string) => attributes.set(name, value),
		style: { removeProperty: () => "", setProperty: () => undefined },
	},
};

const before = globalThis.document;
globalThis.document = page as unknown as Document;
afterAll(() => {
	globalThis.document = before;
});

const shown = () => attributes.get("data-site-theme");

describe("a site theme tried on", () => {
	beforeEach(() => {
		showSiteTheme(null);
		applyLook(DEFAULT_LOOK);
	});

	test("is on the page only, and goes", () => {
		showSiteTheme("mann-co");
		expect(shown()).toBe("mann-co");
		expect(readLook().siteTheme).toBeNull();
		showSiteTheme(null);
		expect(shown()).toBeUndefined();
	});

	test("gives the worn theme back", () => {
		applyLook({ ...DEFAULT_LOOK, siteTheme: "drawing-board" });
		showSiteTheme("mann-co");
		expect(readLook().siteTheme).toBe("drawing-board");
		showSiteTheme(null);
		expect(shown()).toBe("drawing-board");
	});

	test("stays through another change of the look and is never saved", () => {
		showSiteTheme("mann-co");
		applyLook({ ...readLook(), accent: "red" });
		expect(shown()).toBe("mann-co");
		expect(page.cookie).not.toContain("mann-co");
	});

	test("worn while tried, it is the look", () => {
		showSiteTheme("mann-co");
		applyLook({ ...readLook(), siteTheme: "mann-co" });
		showSiteTheme(null);
		expect(shown()).toBe("mann-co");
		expect(readLook().siteTheme).toBe("mann-co");
		expect(page.cookie).toContain("mann-co");
	});
});
