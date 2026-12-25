// The staff console's phone bar (admin-nav-bar.ts): built from the sidebar's
// sections, gated by the same roles, every slot opens a real page, and every
// page the sidebar offers stays reachable on a phone.
import { describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { join } from "node:path";

import type { Role } from "@hype/auth/role-rank";

import { visibleAdminNavGroups } from "./admin-nav";
import {
	ADMIN_BAR_SLOTS,
	activeAdminSection,
	adminBar,
	moreSheetSections,
	sectionHref,
	waitingIn,
	waitingOn,
} from "./admin-nav-bar";

const STAFF: Role[] = ["mod", "admin", "root"];
const APP = join(import.meta.dir, "..", "app");

const titles = (groups: { title: string }[]) => groups.map((g) => g.title);
// Staff pages live under (admin); a staff tool may also be a site page.
const pageFile = (href: string) =>
	join(
		APP,
		href.startsWith("/admin") ? "(admin)" : "(site)",
		...href.split("/"),
		"page.tsx"
	);

describe("admin phone bar", () => {
	for (const role of STAFF) {
		test(`${role}: four sections and More, together every section the sidebar shows`, () => {
			const bar = adminBar(role);
			const visible = visibleAdminNavGroups(role);
			expect(
				bar.tabs.length + (bar.more.length > 0 ? 1 : 0)
			).toBeLessThanOrEqual(ADMIN_BAR_SLOTS);
			expect(titles(bar.tabs)).toEqual([
				"Overview",
				"Players",
				"Support",
				"Community",
			]);
			expect([...titles(bar.tabs), ...titles(bar.more)].sort()).toEqual(
				titles(visible).sort()
			);
		});

		test(`${role}: every tab opens a page in the app router`, () => {
			for (const group of adminBar(role).tabs) {
				expect(existsSync(pageFile(sectionHref(group)))).toBe(true);
			}
		});

		test(`${role}: the tabs and the More sheet reach every page the sidebar does`, () => {
			const bar = adminBar(role);
			const reached = new Set<string>([
				...bar.tabs.map((tab): string => sectionHref(tab)),
				...moreSheetSections(bar).flatMap((g) =>
					g.items.map((i): string => i.href)
				),
			]);
			const offered = visibleAdminNavGroups(role).flatMap((g) =>
				g.items.map((i): string => i.href)
			);
			expect([...reached].sort()).toEqual([...offered].sort());
		});
	}

	test("every page in the bar or the More sheet exists in the app router", () => {
		const bar = adminBar("root");
		const hrefs = moreSheetSections(bar).flatMap((g) =>
			g.items.map((i): string => i.href)
		);
		const missing = hrefs.filter((href) => !existsSync(pageFile(href)));
		expect(missing).toEqual([]);
	});

	test("a page hidden from a role is missing from its bar and More sheet", () => {
		const bar = adminBar("mod");
		const hrefs = [
			...bar.tabs.map((tab): string => sectionHref(tab)),
			...moreSheetSections(bar).flatMap((g) =>
				g.items.map((i): string => i.href)
			),
		];
		for (const rootOnly of ["/admin/servers/config"]) {
			expect(hrefs).not.toContain(rootOnly);
		}
		for (const adminOnly of ["/admin/flags", "/admin/servers/rcon"]) {
			expect(hrefs).not.toContain(adminOnly);
		}
		expect(adminBar("user")).toEqual({ more: [], tabs: [] });
	});

	test("a moderator's Game servers section opens the first page they may see", () => {
		const servers = adminBar("mod").more.find(
			(g) => g.title === "Game servers"
		);
		expect(servers && sectionHref(servers)).toBe("/admin/servers/hosts");
		const adminServers = adminBar("admin").more.find(
			(g) => g.title === "Game servers"
		);
		expect(adminServers && sectionHref(adminServers)).toBe("/admin/servers");
	});
});

describe("active section", () => {
	const groups = visibleAdminNavGroups("root");
	const cases: [string, string | null][] = [
		["/admin", "Overview"],
		["/admin/flags", "Team and site"],
		["/admin/users", "Players"],
		["/admin/users/abc123", "Players"],
		["/admin/posts", "Community"],
		["/admin/support/tickets/42", "Support"],
		["/admin/support/invoices/new", "Shop and gifts"],
		["/admin/servers", "Game servers"],
		["/admin/servers/logs", "Game servers"],
		["/admin/items/new", "Shop and gifts"],
		["/admin/commerce/orders/u1", "Shop and gifts"],
		["/admin/commerce/ledger/u1", "Money and trades"],
		["/admin/progression", "Contracts and seasons"],
		["/admin/progression/daily-pool", "Contracts and seasons"],
		["/admin/progression/player-bounties", "Contracts and seasons"],
		["/admin/progression/sponsored-quests", "Contracts and seasons"],
		["/admin/progression/hire", "Contracts and seasons"],
		["/admin/progression/community-goal", "Contracts and seasons"],
		["/admin/progression/challenge-cards", "Contracts and seasons"],
		["/admin/progression/maniacs", "Community"],
		["/admin/campaigns", "Contracts and seasons"],
		["/admin/no-such-page", null],
		["/", null],
	];
	for (const [pathname, section] of cases) {
		test(`${pathname} is ${section ?? "no section"}`, () => {
			expect(activeAdminSection(pathname, groups)).toBe(section);
		});
	}

	test("a section the role cannot see is never active", () => {
		expect(
			activeAdminSection("/admin/staff", visibleAdminNavGroups("user"))
		).toBeNull();
	});
});

describe("waiting counts", () => {
	const queues = {
		balanceSuggestions: 0,
		banAppeals: 0,
		banReviews: 0,
		communityVotes: 0,
		emotes: 0,
		events: 2,
		gallerySubmissions: null,
		mapRequests: 4,
		missionSubmissions: 0,
		reports: 0,
		serverOrders: 0,
		tickets: 5,
		titaniumRequests: 0,
		tradeBanAppeals: 0,
		workshopReviews: 0,
		writerPosts: 0,
	};

	test("sum the queues of the sections' pages", () => {
		const { more, tabs } = adminBar("root");
		const support = tabs.filter((g) => g.title === "Support");
		expect(waitingIn(support, queues)).toBe(5);
		expect(waitingIn(more, queues)).toBe(4);
		expect(waitingIn(tabs, undefined)).toBe(0);
	});

	test("Workshop votes counts the staff votes and the community votes", () => {
		const items = visibleAdminNavGroups("mod")
			.flatMap((group) => group.items)
			.filter((item) => item.href === "/admin/workshop-reviews");
		expect(items).toHaveLength(1);
		expect(
			waitingOn(items, { ...queues, communityVotes: 3, workshopReviews: 2 })
		).toBe(5);
		expect(waitingOn(items, undefined)).toBe(0);
	});
});
