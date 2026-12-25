/// <reference types="bun" />

// Which language a page is in: the account, then this browser's pick, then
// the browser's own languages, and English for everything else.

import { describe, expect, test } from "bun:test";
import type { SiteLanguage } from "@hype/contracts/languages";

import { preferredLanguages, resolveLanguage } from "./resolve";

describe("preferredLanguages", () => {
	test("reads the header best first, without regions or repeats", () => {
		expect(preferredLanguages("de-AT,de;q=0.9,en;q=0.7,pl;q=0.8")).toEqual([
			"de",
			"pl",
			"en",
		]);
	});

	test("leaves out what the browser refuses, wildcards and nonsense", () => {
		expect(preferredLanguages("pl;q=0, *;q=0.5, en")).toEqual(["en"]);
		expect(preferredLanguages("de;q=abc")).toEqual([]);
		expect(preferredLanguages("")).toEqual([]);
		expect(preferredLanguages(null)).toEqual([]);
	});
});

describe("resolveLanguage", () => {
	const all: readonly SiteLanguage[] = ["en", "de", "pl"];
	const resolve = (
		viewer: { account?: string; browser?: string; cookie?: string },
		reviewed = all,
		offered = reviewed
	) => resolveLanguage({ ...viewer, offered, reviewed });

	test("the account goes before the cookie, the cookie before the browser", () => {
		const viewer = { account: "de", browser: "en", cookie: "pl" };
		expect(resolve(viewer)).toEqual({ chosen: "de", locale: "de" });
		expect(resolve({ ...viewer, account: "" })).toEqual({
			chosen: "pl",
			locale: "pl",
		});
		expect(resolve({ browser: "fr,de;q=0.5" })).toEqual({
			chosen: "",
			locale: "de",
		});
	});

	test("English picked by hand beats a browser in another language", () => {
		expect(resolve({ account: "en", browser: "de" }).locale).toBe("en");
	});

	test("nobody gets a language that is not reviewed, however they ask", () => {
		const viewer = { account: "de", browser: "de-DE", cookie: "de" };
		expect(resolve(viewer, ["en"])).toEqual({ chosen: "", locale: "en" });
	});

	test("a reviewed language that fell behind stays for who picked it", () => {
		expect(resolve({ account: "de" }, all, ["en"]).locale).toBe("de");
		expect(resolve({ browser: "de" }, all, ["en"]).locale).toBe("en");
	});

	test("unknown codes and no header at all are English", () => {
		expect(resolve({ account: "xx", cookie: "<b>" })).toEqual({
			chosen: "",
			locale: "en",
		});
	});
});
