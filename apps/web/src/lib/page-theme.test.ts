/// <reference types="bun" />
import { describe, expect, test } from "bun:test";

import { PAGE_THEME_SCRIPT, showsTheme } from "./page-theme";

const fakeRoot = (...classes: string[]) => {
	const list = new Set(classes);
	return {
		classList: {
			add: (name: string) => list.add(name),
			contains: (name: string) => list.has(name),
		},
		style: { colorScheme: "" },
	};
};

const started = (stored: string | null, prefersDark = true) => {
	const root = fakeRoot("font");
	new Function("localStorage", "matchMedia", "document", PAGE_THEME_SCRIPT)(
		{ getItem: () => stored },
		() => ({ matches: prefersDark }),
		{ documentElement: root }
	);
	return root as unknown as HTMLElement;
};

describe("the theme before the first paint", () => {
	test("dark unless light was chosen", () => {
		expect(showsTheme(started(null, false), "dark")).toBe(true);
		expect(showsTheme(started("dark", false), "dark")).toBe(true);
		expect(showsTheme(started("light"), "light")).toBe(true);
	});

	test("system follows the screen", () => {
		expect(showsTheme(started("system", true), "dark")).toBe(true);
		expect(showsTheme(started("system", false), "light")).toBe(true);
	});
});

test("a page with the other theme, or with none, does not show it yet", () => {
	expect(showsTheme(started("dark"), "light")).toBe(false);
	expect(showsTheme(fakeRoot() as unknown as HTMLElement, "dark")).toBe(false);
	const both = fakeRoot("light", "dark");
	both.style.colorScheme = "dark";
	expect(showsTheme(both as unknown as HTMLElement, "dark")).toBe(false);
});
