/// <reference types="bun" />
// Trying a site theme on (#1784): the page shows it, the look and the cookie
// never do, and the worn one comes back.
import { afterAll, beforeEach, describe, expect, test } from "bun:test";

import {
	applyLook,
	readLook,
	showSiteTheme,
	wearOwnSite,
} from "@/hooks/use-look";
import { DEFAULT_LOOK } from "@/lib/accent";
import { ownSiteOn } from "@/lib/dress-own-site";

const DATA_NAME = /^data-|-([a-z])/g;
const attributes = new Map<string, string>();
const properties = new Map<string, string>();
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
		style: {
			[Symbol.iterator]: () => properties.keys(),
			getPropertyValue: (name: string) => properties.get(name) ?? "",
			removeProperty: (name: string) => properties.delete(name),
			setProperty: (name: string, value: string) => properties.set(name, value),
		},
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

describe("an own design on the website (#1947)", () => {
	const colours = () => ownSiteOn(document.documentElement);

	beforeEach(() => {
		showSiteTheme(null);
		applyLook(DEFAULT_LOOK);
	});

	test("comes with its colours, in place of another design's", () => {
		wearOwnSite({ "--mine-blur": "4px", "--mine-day-page": "#ffffff" });
		wearOwnSite({ "--mine-day-page": "#f4efe4" });
		expect(shown()).toBe("own");
		expect(readLook().siteTheme).toBe("own");
		expect(colours()).toEqual({ "--mine-day-page": "#f4efe4" });
		expect(page.cookie).not.toContain("own");
	});

	test("comes back after a theme that was tried on", () => {
		wearOwnSite({ "--mine-day-page": "#f4efe4" });
		showSiteTheme("mann-co");
		expect(shown()).toBe("mann-co");
		showSiteTheme(null);
		expect(shown()).toBe("own");
		expect(colours()).toEqual({ "--mine-day-page": "#f4efe4" });
	});

	test("stays through another change of the look, and goes with it", () => {
		wearOwnSite({ "--mine-day-page": "#f4efe4" });
		applyLook({ ...readLook(), accent: "red" });
		expect(shown()).toBe("own");
		applyLook({ ...readLook(), siteTheme: null });
		expect(shown()).toBeUndefined();
		expect(colours()).toEqual({});
	});
});
