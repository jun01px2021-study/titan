import { describe, expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { adminNavGroups } from "@/config/admin-nav";
import {
	BOUNTY_QUEUE_PAGES,
	FORUM_ADMIN_PAGES,
	MAP_ADMIN_PAGES,
	PASS_ADMIN_PAGES,
	SPONSORED_QUEST_PAGES,
	SUPPLY_ADMIN_PAGES,
	TICKET_QUEUE_PAGES,
	TRADE_BOT_PAGES,
	WORKSHOP_REVIEW_PAGES,
} from "@/config/admin-tab-pages";

import {
	firstFiles,
	openingTags,
	PAGES,
	pageName,
	pages,
} from "./admin-page-files";

/*
 * A staff page has one name: the menu, the heading and the browser tab say the
 * same words (#1956), and every page is in the menu. A page that is not in the
 * menu is named here with the place staff open it from.
 */
const NOT_IN_MENU: Record<string, string> = {
	"/admin/items/new": "the New item button on Items",
	"/admin/servers/plugins/reload": "the Reload button on Plugins",
	"/admin/servers/plugins/uploads": "the Uploaded plugins button on Plugins",
	"/admin/servers/plugins/uploads/new": "the button on Uploaded plugins",
	"/admin/servers/templates/all": "the All servers row on Server templates",
	"/admin/servers/templates/all/settings": "a tab of All servers",
	"/admin/servers/themes/presets/new": "the New preset button on Map themes",
	"/admin/support/invoices/new": "the New invoice button on Server invoices",
};

/** A menu address that sends on to the page named here. */
const OPENS: Record<string, string> = {
	"/admin/servers/balance": "/admin/servers/balance/[list]",
};

/** More headings a page's file holds, for the other pages it draws. */
const OTHER_HEADINGS: Record<string, string[]> = {
	"/admin/staff": ["Team XP"],
};

const HEADING = /<(?:AdminShell|HistoryView|PageHeader|StaffPage)\b/g;
const HEADING_NAME = /\stitle="([^"]+)"/;
const TAB_NAME =
	/export const metadata: Metadata = \{[^}]*?\btitle:\s*(?:"([^"]+)"|(\w+)\.(\w+)\.title)/;

/** The pages that are tabs of one another (config/admin-tab-pages.ts). */
const TAB_GROUPS: Record<
	string,
	Readonly<Record<string, { path: string; title: string }>>
> = {
	BOUNTY_QUEUE_PAGES,
	FORUM_ADMIN_PAGES,
	MAP_ADMIN_PAGES,
	PASS_ADMIN_PAGES,
	SPONSORED_QUEST_PAGES,
	SUPPLY_ADMIN_PAGES,
	TICKET_QUEUE_PAGES,
	TRADE_BOT_PAGES,
	WORKSHOP_REVIEW_PAGES,
};

const items = adminNavGroups.flatMap((group) => group.items);

const pageFile = (href: string) =>
	join(
		PAGES,
		...(OPENS[href] ?? href).split("/").slice(2).filter(Boolean),
		"page.tsx"
	);

/** The browser tab's name in a page file. */
function tabName(page: string): string | undefined {
	const [, own, group = "", tab = ""] =
		readFileSync(page, "utf8").match(TAB_NAME) ?? [];
	return own ?? TAB_GROUPS[group]?.[tab]?.title;
}

/** The names in the headings of a source file. */
const headingNames = (source: string) =>
	openingTags(source, HEADING).flatMap(
		(tag) => tag.match(HEADING_NAME)?.[1] ?? []
	);

/** The names in the headings a page draws, from the page down. */
const headings = (page: string) =>
	firstFiles(page, (source) => headingNames(source).length > 0).flatMap(
		(file) => headingNames(readFileSync(file, "utf8"))
	);

describe("a staff page has one name", () => {
	for (const { description, href, title } of items) {
		test(`${href} is ${title}`, () => {
			const page = pageFile(href);
			expect(existsSync(page)).toBe(true);
			expect(tabName(page)).toBe(title);
			const others = OTHER_HEADINGS[href] ?? [];
			const names = headings(page).filter((name) => !others.includes(name));
			expect([...new Set(names)]).toEqual([title]);
			expect(description).toBeTruthy();
		});
	}
});

describe("every staff page is in the menu", () => {
	const inMenu = new Set<string>([
		...items.map((item) => item.href),
		...Object.values(TAB_GROUPS).flatMap((group) =>
			Object.values(group).map((tab) => tab.path)
		),
	]);
	const addresses = pages
		.map((page) => `/admin/${pageName(page)}`.replace("/page.tsx", ""))
		// One player, server or list opens from the page that lists them.
		.filter((address) => !address.includes("["));

	test("or is listed with the place it opens from", () => {
		expect(addresses.length).toBeGreaterThan(60);
		const missing = addresses.filter((address) => !inMenu.has(address));
		expect(missing.sort()).toEqual(Object.keys(NOT_IN_MENU).sort());
	});

	test("the tabs of a page belong to a page in the menu", () => {
		const hrefs = new Set<string>(items.map((item) => item.href));
		const lost = Object.entries(TAB_GROUPS)
			.filter(([, group]) =>
				Object.values(group).every((tab) => !hrefs.has(tab.path))
			)
			.map(([name]) => name);
		expect(lost).toEqual([]);
	});
});
