/// <reference types="bun" />
// The preview of a site theme wears that theme and never the page's (#1891).
import { describe, expect, test } from "bun:test";

import { setSiteTheme } from "./page-styles";

/** A document whose root has only attributes. */
function pageWith(attributes: Record<string, string>) {
	const kept = new Map(Object.entries(attributes));
	const target = {
		documentElement: {
			removeAttribute: (name: string) => kept.delete(name),
			setAttribute: (name: string, value: string) => kept.set(name, value),
		},
	} as unknown as Document;
	return { kept, target };
}

describe("the website's theme inside a preview", () => {
	test("is the theme asked for, whatever the page wears", () => {
		const { kept, target } = pageWith({ "data-site-theme": "mann-co" });
		setSiteTheme(target, "saturnrise");
		expect(kept.get("data-site-theme")).toBe("saturnrise");
	});

	test("is none for the normal look", () => {
		const { kept, target } = pageWith({ "data-site-theme": "mann-co" });
		setSiteTheme(target, null);
		expect(kept.has("data-site-theme")).toBe(false);
	});

	test("shows in the staff console too", () => {
		const { kept, target } = pageWith({ "data-staff-console": "" });
		setSiteTheme(target, "australium");
		expect([...kept]).toEqual([["data-site-theme", "australium"]]);
	});

	test("is left alone when a preview names none", () => {
		const { kept, target } = pageWith({ "data-site-theme": "mann-co" });
		setSiteTheme(target, undefined);
		expect(kept.get("data-site-theme")).toBe("mann-co");
	});
});
