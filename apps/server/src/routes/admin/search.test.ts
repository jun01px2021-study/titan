// GET /api/admin/search (#1126): who may ask, which groups each role gets,
// and that reports, issues and other tickets each land in one group.
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import type { AdminSearchResult } from "@hype/contracts/admin-search";

import {
	type Cast,
	call,
	db,
	getJson,
	oid,
	setUpCast,
	type TestUser,
	tearDown,
} from "../../testing/staff-content-harness";

let cast: Cast;

const search = (q: string, user: TestUser) =>
	getJson<AdminSearchResult>(
		`/api/admin/search?q=${encodeURIComponent(q)}`,
		user
	);

const kinds = (result: AdminSearchResult) => result.groups.map((g) => g.kind);

const group = (result: AdminSearchResult, kind: string) =>
	result.groups.find((g) => g.kind === kind)?.items ?? [];

beforeAll(async () => {
	cast = await setUpCast();
	const ticket = (
		number: number,
		category: string,
		subject: string,
		extra = {}
	) => ({
		category,
		number,
		subject,
		userId: oid(cast.alice.id),
		...extra,
	});
	await db.SupportTicketModel.create([
		ticket(9101, "General", "Wobbly question"),
		// The old ticket of report 9102, kept by the copy (#1629): not found twice.
		ticket(9102, "Player Report", "Wobbly aimbot"),
	]);
	await db.PlayerReportModel.create([
		ticket(9102, "Player Report", "Wobbly aimbot"),
	]);
	await db.BugReportModel.create([
		ticket(9103, "Website Bug", "Wobbly button", {
			github: { issue: 4242, url: "https://github.com/example/repo/issues/1" },
		}),
		ticket(9105, "Map Exploit", "Wobbly fence", {
			bug: { area: "map-exploits" },
		}),
	]);
});
afterAll(tearDown);

describe("GET /api/admin/search", () => {
	test("staff only", async () => {
		expect((await call("GET", "/api/admin/search?q=al")).status).toBe(401);
		expect(
			(await call("GET", "/api/admin/search?q=al", cast.alice)).status
		).toBe(403);
	});

	test("orders are for admins, players for every staff member", async () => {
		const mod = await search(cast.alice.steamId, cast.mod);
		expect(group(mod, "players").map((p) => p.id)).toEqual([cast.alice.id]);
		expect(kinds(mod)).not.toContain("orders");
		const admin = await search(cast.alice.steamId, cast.admin);
		expect(group(admin, "orders")[0]?.href).toBe(
			`/admin/commerce/orders/${cast.alice.id}`
		);
	});

	test("a ticket is a report, an issue or a plain ticket, never two", async () => {
		const found = await search("wobbly", cast.mod);
		expect(kinds(found)).toEqual(["tickets", "reports", "issues"]);
		const hrefs = (kind: string) => group(found, kind).map((t) => t.href);
		expect(hrefs("tickets")).toEqual(["/admin/support/tickets/9101"]);
		expect(hrefs("reports")).toEqual(["/admin/reports/9102"]);
		expect(hrefs("issues")).toEqual([
			"/admin/bug-reports/9105",
			"/admin/bug-reports/9103",
		]);
	});

	test("an issue is found by its GitHub number and its ticket number", async () => {
		const [byIssue, byTicket] = await Promise.all([
			search("#4242", cast.mod),
			search("9103", cast.mod),
		]);
		for (const found of [byIssue, byTicket]) {
			expect(group(found, "issues")[0]).toMatchObject({
				href: "/admin/bug-reports/9103",
				title: "Wobbly button",
			});
		}
		expect(group(byIssue, "issues")[0]?.sub).toContain("GitHub #4242");
	});

	test("a player's reports come with the player", async () => {
		const found = await search(cast.alice.steamId, cast.mod);
		expect(group(found, "reports").map((r) => r.title)).toEqual([
			"Wobbly aimbot",
		]);
	});
});
