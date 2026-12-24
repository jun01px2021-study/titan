// What the map themes pages say about a server's report (titantf/titan#330).
import { describe, expect, test } from "bun:test";

import {
	answerText,
	askedText,
	choiceNote,
	savedChoices,
	themeWhy,
} from "./theme-model";

const NOTHING = { always: "", every: "", next: "", now: "" };
const CHRISTMAS = new Date("2026-12-24T00:00:00Z");
const NEW_YEAR = new Date("2026-12-31T09:00:00Z");

describe("why a theme is on", () => {
	test("says who chose it", () => {
		expect(themeWhy({ ...NOTHING, from: "nobody" })).toBe(
			"Nobody chose a theme for this map"
		);
		const date = { ...NOTHING, from: "date", now: "storm" } as const;
		expect(themeWhy(date, NEW_YEAR)).toBe(
			"New Year is on: every server has Twilight until it ends on 1 January"
		);
		expect(themeWhy(date, CHRISTMAS)).toContain("Christmas week is on");
		expect(themeWhy(date, new Date(NEW_YEAR.getTime() - 1))).toContain(
			"Christmas week is on"
		);
		expect(themeWhy({ ...NOTHING, from: "map", always: "night" })).toBe(
			"Saved for this map, every time it runs"
		);
	});

	test("says that it was random, only for the choice that won", () => {
		const random = { ...NOTHING, every: "random" };
		expect(themeWhy({ ...random, from: "every" })).toBe(
			"Picked at random. Saved for every map on this server"
		);
		expect(themeWhy({ ...random, from: "admin", now: "night" })).toBe(
			"An admin chose it for this map, until it ends"
		);
	});
});

describe("the choices of a server", () => {
	test("lists only what is set, first in line first", () => {
		expect(savedChoices(NOTHING)).toEqual([]);
		expect(
			savedChoices({
				always: "none",
				every: "random",
				next: "night",
				now: "",
			}).map(({ theme, where }) => [theme, where])
		).toEqual([
			["night", null],
			["none", "always"],
			["random", "every"],
		]);
	});

	test("warns before a choice that does less or more than it seems", () => {
		const state = {
			always: "",
			from: "nobody",
			map: "koth_harvest",
			night: false,
		} as const;
		expect(choiceNote(state, "night", "now")).toBe("");
		expect(choiceNote({ ...state, night: true }, "night", "now")).toContain(
			"night on koth_harvest already"
		);
		expect(choiceNote(state, "none", "every")).toContain("removes every theme");
		expect(
			choiceNote({ ...state, always: "sunset" }, "storm", "every")
		).toContain("own saved theme (Sunset)");
		const date = { ...state, from: "date" } as const;
		expect(choiceNote(date, "storm", "now", undefined, NEW_YEAR)).toContain(
			"shows after it"
		);
		expect(choiceNote(date, "storm", "now", undefined, CHRISTMAS)).toBe("");
		expect(choiceNote(date, "storm", "every", undefined, CHRISTMAS)).toContain(
			"shows after New Year"
		);
	});

	test("shows what the command said, not the log lines around it", () => {
		const log =
			"L 12/24/2026 - 01:16:36: [titan-seasonal.smx] Theme: sunset on\n";
		const said = "titan.tf | Sunset: this map.";
		expect(answerText(`${log}${said}\n`)).toBe("Sunset: this map.");
		expect(answerText(log)).toBe(log.trim());
	});

	test("says what was sent", () => {
		const map = "koth_harvest";
		expect(askedText({ map, theme: "night", where: "now" })).toBe(
			"Night for koth_harvest, until it ends"
		);
		expect(askedText({ map, theme: "auto", where: "every" })).toBe(
			"Take back the theme for every map"
		);
	});
});
