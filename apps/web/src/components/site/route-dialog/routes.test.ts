/// <reference types="bun" />

import { describe, expect, test } from "bun:test";
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";

import {
	DIALOG_ROUTES,
	dialogRouteOf,
	needsFullPage,
	opensOver,
	PAGES_BESIDE,
	slotPath,
} from "./routes";

const SITE = join(import.meta.dir, "../../../app/(site)");
const CONSOLE = join(import.meta.dir, "../../../app/(admin)/admin");
const PAGE = /[\\/]page\.tsx$/;
const GROUP = /\/\([^)]+\)(?=\/|$)/g;
const VOTE = "0123456789abcdef01234567";

/** In the slot, with a dialog of their own (@modal/default.tsx). */
const OWN_DIALOG = ["/login"];

const addresses = (dir: string) =>
	readdirSync(dir, { recursive: true })
		.map(String)
		.filter((file) => PAGE.test(file))
		.map((file) => `/${file.replace(PAGE, "").replaceAll("\\", "/")}`);

describe("the pages of the route dialog (#2015)", () => {
	const slotOf = (dir: string) =>
		addresses(join(dir, "@modal")).map((page) => page.replace("(.)", ""));
	const inSlot = [
		...slotOf(SITE),
		...slotOf(CONSOLE).map((page) => `/admin${page}`),
	];

	test("every page in the slot is in the table, and the other way round", () => {
		const listed: string[] = [...DIALOG_ROUTES, ...OWN_DIALOG];
		expect(inSlot.toSorted()).toEqual(listed.toSorted());
	});

	const full = new Set(
		[...addresses(SITE), ...addresses(CONSOLE).map((page) => `/admin${page}`)]
			.filter((page) => !page.includes("/@modal"))
			.map((page) => page.replace(GROUP, ""))
	);

	test("a page whose address looks like a dialog's is known as a page", () => {
		const isDialog = new Set<string>(DIALOG_ROUTES);
		const beside = [...full].filter(
			(page) =>
				!(page.includes("[") || isDialog.has(page)) &&
				DIALOG_ROUTES.some((route) =>
					new RegExp(`^${route.replace(/\[\w+\]/g, "[^/]+")}$`).test(page)
				)
		);
		expect(PAGES_BESIDE.toSorted()).toEqual(beside.toSorted());
		for (const page of beside) {
			expect(dialogRouteOf(page)).toBeNull();
			expect(needsFullPage("/", page)).toBe(true);
		}
		expect(needsFullPage("/workshop", `/workshop/${VOTE}`)).toBe(false);
		expect(needsFullPage("/workshop", "/login")).toBe(false);
	});

	test("a page of the site does not open over the staff console", () => {
		expect(opensOver("/admin/reports", `/forum/votes/${VOTE}`)).toBe(false);
		expect(needsFullPage("/admin", `/forum/votes/${VOTE}`)).toBe(true);
		expect(opensOver("/admin/bug-reports", "/admin/bug-reports/7")).toBe(true);
		expect(opensOver("/forum/votes", "/admin/bug-reports/7")).toBe(false);
		expect(opensOver("/administrators", `/forum/votes/${VOTE}`)).toBe(true);
	});

	test("every dialog has a full page at the same address", () => {
		expect(DIALOG_ROUTES.filter((route) => !full.has(route))).toEqual([]);
		// Without it a link from the staff console would show a 404.
		expect(existsSync(join(SITE, "default.tsx"))).toBe(true);
		expect(existsSync(join(CONSOLE, "default.tsx"))).toBe(true);
	});

	test("an address finds its own page", () => {
		for (const pick of ["", "/ff2", "/ff2/45", "/ma-subtitles/10b/t_1_1"]) {
			expect(dialogRouteOf(`/workshop/balance/new${pick}`)).toBe(
				"/workshop/balance/new/[[...pick]]"
			);
		}
		expect(dialogRouteOf(`/workshop/balance/${VOTE}`)).toBe(
			"/workshop/balance/[id]"
		);
		expect(dialogRouteOf(`/workshop/balance/${VOTE}/edit`)).toBe(
			"/workshop/balance/[id]/edit"
		);
		expect(dialogRouteOf("/workshop/balance/weapon/x1000-pvp/a_bat")).toBe(
			"/workshop/balance/weapon/[list]/[id]"
		);
		expect(dialogRouteOf(`/workshop/${VOTE}`)).toBe("/workshop/[id]");
		for (const page of ["/", "/workshop", "/workshop/balance"]) {
			expect(dialogRouteOf(page)).toBeNull();
		}
	});

	test("what a form made is the next page, not a dialog over the form", () => {
		const vote = `/workshop/balance/${VOTE}`;
		expect(opensOver("/workshop/balance", vote)).toBe(true);
		expect(opensOver(vote, `${vote}/edit`)).toBe(true);
		expect(opensOver(`${vote}/edit`, vote)).toBe(false);
		expect(opensOver("/workshop/balance/new", vote)).toBe(false);
		expect(opensOver("/workshop/balance/new/ff2/45", vote)).toBe(false);
		expect(opensOver("/workshop/balance", "/workshop")).toBe(false);
	});

	test("the page behind a dialog loads again as a page", () => {
		const vote = `/workshop/balance/${VOTE}`;
		expect(opensOver(vote, vote)).toBe(false);
	});

	test("the slot's segments give the address it holds", () => {
		expect(slotPath(["(.)workshop", "balance", VOTE])).toBe(
			`/workshop/balance/${VOTE}`
		);
		expect(slotPath(["(.)titanium", "requests", "12"], true)).toBe(
			"/admin/titanium/requests/12"
		);
		expect(slotPath(["(.)workshop", "balance", "new", "ff2/45"])).toBe(
			"/workshop/balance/new/ff2/45"
		);
		expect(slotPath([])).toBe("");
		expect(slotPath(["__DEFAULT__"])).toBe("");
	});
});
