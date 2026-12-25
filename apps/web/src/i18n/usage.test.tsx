/// <reference types="bun" />

// The texts of the menus, the settings page and the birthday banner are in the
// lists translators work from (english-nav.ts, english-settings.ts,
// english-birthday.ts), the lists stay out of the browser, and no picker shows
// while there is nothing to pick.

import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { EMAIL_TOPIC_LABELS } from "@hype/contracts/email-topics";
import { PUSH_CATEGORIES } from "@hype/contracts/push-limits";
import { NEWS_LABEL } from "@hype/contracts/whats-new-labels";
import { renderToStaticMarkup } from "react-dom/server";

import { categoryOf } from "@/components/core/notification-categories";
import {
	SETTINGS_SUMMARY,
	SETTINGS_TABS,
} from "@/components/core/settings-nav";
import { NAV_ENTRIES, NAV_SUBMENUS } from "@/config/nav-places";
import type { NavChild } from "@/config/nav-types";
import { FESTIVE_NAV } from "@/lib/festive-nav";

import { ENGLISH } from "./catalogues";
import { LanguageRow, LanguageSubmenu } from "./language-items";
import { withTitles } from "./nav-titles";

const SRC = join(import.meta.dir, "..");
const NAV = new Set(ENGLISH.nav);
const ALL = new Set(Object.values(ENGLISH).flat());

/** `t("...")` with the text right there. */
const LITERAL = /\bt\(\s*("(?:[^"\\\n]|\\.)*")/g;
const USES_I18N = /from "(?:@\/i18n|\.)\/(?:provider|server)"/;
const READS_LISTS =
	/from "[^"]*(?:catalogues|english-birthday|english-nav|english-settings)"/;

const SOURCE = /\.tsx?$/;
const TEST = /\.test\.tsx?$/;

const files = readdirSync(SRC, { encoding: "utf8", recursive: true })
	.map((path) => path.replaceAll("\\", "/"))
	.filter((path) => SOURCE.test(path) && !TEST.test(path))
	.map((path) => ({ path, source: readFileSync(join(SRC, path), "utf8") }));

interface Page {
	children?: NavChild[];
	longTitle?: string;
	pages?: NavChild[];
	title: string;
}

const titlesOf = (page: Page): string[] => [
	page.title,
	...(page.longTitle ? [page.longTitle] : []),
	...[...(page.children ?? []), ...(page.pages ?? [])].flatMap(titlesOf),
];

const missing = (texts: readonly string[], list: ReadonlySet<string>) =>
	texts.filter((text) => !list.has(text));

describe("every translated text is in a list", () => {
	test('each t("...") of the source', () => {
		const used = files
			.filter(({ source }) => USES_I18N.test(source))
			.flatMap(({ path, source }) =>
				[...source.matchAll(LITERAL)].map(([, text = '""']) => ({
					path,
					text: JSON.parse(text) as string,
				}))
			);
		expect(used.length).toBeGreaterThan(100);
		expect(used.filter(({ text }) => !ALL.has(text))).toEqual([]);
	});

	test("the names in the menus", () => {
		const titles = [
			...[...NAV_ENTRIES.values()].flatMap(titlesOf),
			...NAV_SUBMENUS.map((menu) => menu.title),
			...Object.values(FESTIVE_NAV).map((row) => row.title),
		];
		expect(missing(titles, NAV)).toEqual([]);
	});

	test("the names and lines of the settings", () => {
		const tabs = SETTINGS_TABS.flatMap((tab) => [
			tab.title,
			tab.description ?? SETTINGS_SUMMARY,
		]);
		const rows = [
			...Object.values(NEWS_LABEL).flatMap((row) => [
				row.title,
				row.description,
			]),
			...Object.values(EMAIL_TOPIC_LABELS).flatMap((row) => [
				row.label,
				row.description,
			]),
			...PUSH_CATEGORIES.map((key) => categoryOf(key).label),
		];
		expect(missing([...tabs, ...rows], ALL)).toEqual([]);
	});
});

describe("what the browser gets", () => {
	test("only the server reads the catalogues", () => {
		const readers = files
			.filter(({ source }) => READS_LISTS.test(source))
			.map(({ path }) => path)
			.toSorted();
		expect(readers).toEqual(["i18n/catalogues.ts", "i18n/server.ts"]);
	});

	test("no language picker while English is the only language", () => {
		expect(renderToStaticMarkup(<LanguageRow />)).toBe("");
		expect(
			renderToStaticMarkup(<LanguageSubmenu rowClassName="" tileClassName="" />)
		).toBe("");
	});

	test("a page of the menu keeps everything but its titles", () => {
		const page = { href: "/market", pages: [], title: "Market" };
		expect(withTitles(page, (text) => `<${text}>`)).toEqual({
			...page,
			title: "<Market>",
		});
	});
});
