/// <reference types="bun" />

// The translation files (docs: Community > Translations). A pull request of a
// translator fails here when a placeholder is lost or a key is not a text of
// the site. A missing translation is fine: that text shows in English.

import { describe, expect, test } from "bun:test";
import {
	LANGUAGE_CODES,
	LANGUAGE_NAMES,
	REVIEWED_LANGUAGES,
} from "@hype/contracts/languages";

import {
	type Area,
	CATALOGUES,
	ENGLISH,
	messagesOf,
	missingIn,
	OFFERED_LANGUAGES,
	offeredOf,
} from "./catalogues";
import { placeholdersOf, translate } from "./translate";

const AREAS = Object.keys(ENGLISH) as Area[];

describe("the English texts", () => {
	test("each is in one list, once", () => {
		const all = AREAS.flatMap((area) => ENGLISH[area]);
		expect(all.filter((text, i) => all.indexOf(text) !== i)).toEqual([]);
	});
});

describe.each(Object.entries(CATALOGUES))("%s", (_code, catalogue) => {
	test.each(AREAS)("%s: every key is a text of the site", (area) => {
		const known = new Set(ENGLISH[area]);
		expect(Object.keys(catalogue[area]).filter((k) => !known.has(k))).toEqual(
			[]
		);
	});

	test.each(AREAS)("%s: placeholders stay as they are", (area) => {
		const changed = Object.entries(catalogue[area]).filter(
			([english, translated]) =>
				translated !== "" &&
				placeholdersOf(english).join() !== placeholdersOf(translated).join()
		);
		expect(changed).toEqual([]);
	});

	test.each(AREAS)("%s: no spaces around a text and no HTML", (area) => {
		const odd = Object.values(catalogue[area]).filter(
			(text) => text !== text.trim() || text.includes("<")
		);
		expect(odd).toEqual([]);
	});
});

describe("the languages players get", () => {
	test("only reviewed ones: a draft is never offered, however complete", () => {
		for (const code of OFFERED_LANGUAGES) {
			expect(REVIEWED_LANGUAGES).toContain(code);
		}
		expect(offeredOf(["en"])).toEqual(["en"]);
		expect(offeredOf([])).toEqual(["en"]);
	});

	test("a reviewed language is offered while it is nearly complete", () => {
		const texts = AREAS.flatMap((area) => ENGLISH[area]).length;
		for (const [code, catalogue] of Object.entries(CATALOGUES)) {
			const ready = missingIn(catalogue).length <= texts * 0.1;
			expect([
				code,
				offeredOf(["en", "de", "pl"]).some((c) => c === code),
			]).toEqual([code, ready]);
		}
	});

	test("every language has a name", () => {
		expect(Object.keys(LANGUAGE_NAMES).toSorted()).toEqual(
			[...LANGUAGE_CODES].toSorted()
		);
	});
});

describe("translate", () => {
	test("English sends no strings and shows the text of the code", () => {
		for (const area of AREAS) {
			expect(messagesOf("en", area)).toEqual({});
		}
		expect(translate({}, "Change avatar")).toBe("Change avatar");
		expect(translate({}, "{title} pages", { title: "Market" })).toBe(
			"Market pages"
		);
	});

	test("a missing or empty translation shows in English", () => {
		expect(translate({ Done: "" }, "Done")).toBe("Done");
		expect(translate({ Done: "Fertig" }, "Done")).toBe("Fertig");
		expect(translate({}, "toString")).toBe("toString");
	});

	test("a value is put in as it is, also when it looks like a placeholder", () => {
		expect(translate({}, "{a} and {b}", { a: "{b}", b: "$& <i>" })).toBe(
			"{b} and $& <i>"
		);
	});
});
