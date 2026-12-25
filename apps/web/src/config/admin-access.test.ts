// The staff console follows what the owner changed on /admin/staff/access
// (#498): menu, phone bar, search and page guards, all with the same roles.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
	FEATURE_FLAG_KEYS,
	type FeatureFlags,
} from "@hype/contracts/flag-registry";
import {
	type SavedStaffAccess,
	STAFF_ACCESS,
	STAFF_ACCESS_KEYS,
} from "@hype/contracts/staff-access";

import {
	consoleEntries,
	settingEntries,
} from "@/components/admin/search/admin-search-index";
import type { Me } from "@/lib/types";

import { canUse, pageMinRole } from "./admin-access";
import { adminNavGroups, visibleAdminNavGroups } from "./admin-nav";
import { adminBar } from "./admin-nav-bar";

const PAGES = fileURLToPath(new URL("../app/(admin)/", import.meta.url));
const flags = Object.fromEntries(
	FEATURE_FLAG_KEYS.map((key) => [key, true])
) as FeatureFlags;

const hrefsOf = (groups: { items: { href: string }[] }[]) =>
	groups.flatMap(({ items }) => items.map(({ href }) => href));
const menu = (role: string, saved?: SavedStaffAccess) =>
	hrefsOf(visibleAdminNavGroups(role, flags, saved));

/** Pages that are one feature, with it. */
const featurePages = STAFF_ACCESS_KEYS.flatMap((key) => {
	const { page, pageOpensWithIt, role } = STAFF_ACCESS[key];
	return page && pageOpensWithIt ? [{ key, page, role }] : [];
});

describe("pages of a feature", () => {
	test("have the built-in role in the menu, and a guard for that feature", () => {
		const items = adminNavGroups.flatMap(({ items: all }) => all);
		for (const { key, page, role } of featurePages) {
			const item = items.find(({ href }) => href === page);
			expect(`${page} ${item?.minRole}`).toBe(`${page} ${role}`);
			const source = readFileSync(`${PAGES}${page.slice(1)}/page.tsx`, "utf8");
			// The formatter may put the arguments on their own lines.
			expect(source).toMatch(new RegExp(`requireAdminAccess\\(\\s*"${key}"`));
		}
	});

	test("use the built-in role until the owner changes it", () => {
		expect(pageMinRole("/admin/gallery", "mod")).toBe("mod");
		expect(pageMinRole("/admin/gallery", "mod", { gallery: "root" })).toBe(
			"root"
		);
		expect(pageMinRole("/admin/users", "mod", { gallery: "root" })).toBe("mod");
	});
});

describe("the console", () => {
	const taken: SavedStaffAccess = { gallery: "admin", siteAlerts: "root" };
	const given: SavedStaffAccess = { siteAlerts: "mod" };

	test("the menu and the phone bar drop and add the page", () => {
		expect(menu("mod")).toContain("/admin/gallery");
		expect(menu("mod", taken)).not.toContain("/admin/gallery");
		expect(menu("admin", taken)).toContain("/admin/gallery");
		expect(menu("admin", taken)).not.toContain("/admin/alerts");
		expect(menu("root", taken)).toEqual(menu("root"));
		expect(menu("mod", given)).toContain("/admin/alerts");
		const bar = adminBar("mod", flags, taken);
		expect(hrefsOf([...bar.tabs, ...bar.more])).not.toContain("/admin/gallery");
	});

	test("the search finds it for the same roles", () => {
		const found = (role: string, saved?: SavedStaffAccess) =>
			consoleEntries(role, flags, saved).map(({ href }) => href);
		expect(found("mod", taken)).not.toContain("/admin/gallery");
		expect(found("mod", given)).toContain("/admin/alerts");
		const settings = settingEntries("mod", given).map(({ href }) => href);
		expect(settings).toContain("/admin/alerts#global-title");
	});

	test("the access page itself is for all staff, whatever is saved", () => {
		const all = Object.fromEntries(
			STAFF_ACCESS_KEYS.map((key) => [key, "root"])
		) as SavedStaffAccess;
		expect(menu("mod", all)).toContain("/admin/staff/access");
		expect(menu("user", all)).toEqual([]);
	});
});

describe("buttons", () => {
	const as = (role: string, staffAccess?: SavedStaffAccess) =>
		({ staffAccess, user: { role } }) as unknown as Me;

	test("follow the same roles", () => {
		expect(canUse(null, "gallery")).toBe(false);
		expect(canUse(as("mod"), "gallery")).toBe(true);
		expect(canUse(as("mod"), "siteAlerts")).toBe(false);
		expect(canUse(as("mod", { siteAlerts: "mod" }), "siteAlerts")).toBe(true);
		expect(canUse(as("admin", { gallery: "root" }), "gallery")).toBe(false);
		expect(canUse(as("root", { gallery: "root" }), "gallery")).toBe(true);
	});
});
