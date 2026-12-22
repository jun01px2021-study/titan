// Staff applications on the staff console (/admin/applications, #1363): who
// may list, add, edit and delete them, the cursor and filter checks, and the
// ticket-to-application mapping the old ticket links redirect with.
import { describe, expect, test } from "bun:test";
import type {
	ApplicationDetail,
	ApplicationListResponse,
} from "@hype/contracts/admin-applications";
import type { StaffPosition } from "@hype/contracts/staff-applications";
import { ServerLogModel } from "@hype/db";

import type { SessionUser } from "../../testing/session-users";
import { loadParityAdminSuite } from "./parity-admin.fixtures";

const { call, makeUser, staff } = await loadParityAdminSuite();

const json = async <T>(res: Response) => (await res.json()) as T;
const codeOf = async (res: Response) =>
	(await json<{ error: { code: string } }>(res)).error.code;

const add = (
	applicant: SessionUser,
	position: StaffPosition = "moderator",
	user: SessionUser = staff.mod
) =>
	call("POST", "/api/admin/applications", {
		body: {
			message: "Sent on Discord: I would like to help on the servers.",
			position,
			steamId: applicant.steamId,
		},
		user,
	});

const list = async (query: string) =>
	json<ApplicationListResponse>(
		await call("GET", `/api/admin/applications?${query}`, { user: staff.mod })
	);

describe("permissions", () => {
	test("players cannot open the list; signed out is 401", async () => {
		const player = await makeUser("user");
		expect(
			(await call("GET", "/api/admin/applications", { user: player })).status
		).toBe(403);
		expect((await call("GET", "/api/admin/applications")).status).toBe(401);
		const applicant = await makeUser("user");
		expect((await add(applicant, "moderator", player)).status).toBe(403);
	});

	test("a mod adds, views and edits; only an admin deletes", async () => {
		const applicant = await makeUser("user", "Route Applicant");
		const created = await add(applicant);
		expect(created.status).toBe(201);
		const row = await json<ApplicationDetail>(created);
		expect(row).toMatchObject({
			addedBy: { id: staff.mod.id },
			applicant: { id: applicant.id, name: "Route Applicant" },
			position: "moderator",
			status: "new",
			statusSet: false,
		});
		expect(row.answers[0]?.title).toBe("Added by staff");
		expect(row.eligibility.checks.length).toBeGreaterThan(0);
		// The apply form's checklist, without the applicant's email.
		expect("known" in row.eligibility).toBe(false);

		const view = await call("GET", `/api/admin/applications/${row.id}`, {
			user: staff.mod,
		});
		expect(view.status).toBe(200);

		const edit = await call("PATCH", `/api/admin/applications/${row.id}`, {
			body: { position: "hero", status: "reviewing" },
			user: staff.mod,
		});
		expect(await json<ApplicationDetail>(edit)).toMatchObject({
			position: "hero",
			status: "reviewing",
			statusSet: true,
		});

		const modDelete = await call(
			"DELETE",
			`/api/admin/applications/${row.id}`,
			{ body: { reason: "Not ours" }, user: staff.mod }
		);
		expect(modDelete.status).toBe(403);
		const adminDelete = await call(
			"DELETE",
			`/api/admin/applications/${row.id}`,
			{ body: { reason: "Duplicate application" }, user: staff.admin }
		);
		expect(adminDelete.status).toBe(200);
		expect(
			(
				await call("GET", `/api/admin/applications/${row.id}`, {
					user: staff.mod,
				})
			).status
		).toBe(404);
		const logs = await ServerLogModel.find({
			message: new RegExp(`application ${row.id}`),
		}).lean();
		expect(logs.length).toBe(3);
	});

	test("an unknown SteamID is 404; a card designer cannot be listed", async () => {
		const unknown = await call("POST", "/api/admin/applications", {
			body: { message: "Hi", position: "hero", steamId: "76561190000000000" },
			user: staff.mod,
		});
		expect(unknown.status).toBe(404);
		const applicant = await makeUser("user");
		const row = await json<ApplicationDetail>(
			await add(applicant, "card-designer")
		);
		const res = await call("PATCH", `/api/admin/applications/${row.id}`, {
			body: { listed: true },
			user: staff.mod,
		});
		expect(res.status).toBe(400);
		expect(await codeOf(res)).toBe("NOT_A_CANDIDACY");
	});
});

describe("list", () => {
	test("a bad cursor or filter is refused", async () => {
		const badCursor = await call(
			"GET",
			"/api/admin/applications?cursor=not-a-cursor",
			{ user: staff.mod }
		);
		expect(badCursor.status).toBe(400);
		expect(await codeOf(badCursor)).toBe("INVALID_CURSOR");
		for (const query of ["role=janitor", "status=maybe", "date=2y"]) {
			// biome-ignore lint/performance/noAwaitInLoops: one request at a time keeps a failure readable
			const res = await call("GET", `/api/admin/applications?${query}`, {
				user: staff.mod,
			});
			expect(res.status).toBe(400);
		}
	});

	test("filters by applicant and pages with the cursor", async () => {
		const applicant = await makeUser("user", "Paged Applicant");
		const first = await json<ApplicationDetail>(await add(applicant));
		const second = await json<ApplicationDetail>(await add(applicant, "hero"));
		const page = await list(`applicant=${applicant.steamId}&limit=1`);
		expect(page.items.map((r) => r.id)).toEqual([second.id]);
		const next = await list(
			`applicant=${applicant.steamId}&limit=1&cursor=${encodeURIComponent(page.nextCursor ?? "")}`
		);
		expect(next.items.map((r) => r.id)).toEqual([first.id]);
		expect(next.nextCursor).toBeNull();
	});

	test("filters by role, status, date and eligibility", async () => {
		const applicant = await makeUser("user", "Filtered Applicant");
		const mod = await json<ApplicationDetail>(await add(applicant));
		const designer = await json<ApplicationDetail>(
			await add(applicant, "card-designer")
		);
		const ids = async (query: string) =>
			(await list(`applicant=${applicant.steamId}&${query}`)).items.map(
				(r) => r.id
			);
		expect(await ids("role=card-designer")).toEqual([designer.id]);
		expect(await ids("role=moderator")).toEqual([mod.id]);
		expect(await ids("date=7d")).toEqual([designer.id, mod.id]);
		// A brand new account meets no moderator requirement but a card
		// designer only needs no ban in force.
		expect(await ids("eligibility=eligible")).toEqual([designer.id]);
		expect(await ids("eligibility=not-eligible")).toEqual([mod.id]);

		await call("PATCH", `/api/admin/applications/${mod.id}`, {
			body: { status: "accepted" },
			user: staff.mod,
		});
		expect(await ids("status=accepted")).toEqual([mod.id]);
		expect(await ids("status=new")).toEqual([designer.id]);
	});
});

describe("old ticket links", () => {
	test("an application's ticket maps to its id, and Support no longer lists or counts it", async () => {
		const applicant = await makeUser("user");
		const row = await json<ApplicationDetail>(await add(applicant));
		const mapped = await call(
			"GET",
			`/api/admin/applications/by-ticket/${row.ticketNumber}`,
			{ user: staff.mod }
		);
		expect(await json<{ id: string }>(mapped)).toEqual({ id: row.id });
		const none = await call(
			"GET",
			"/api/admin/applications/by-ticket/999999999",
			{ user: staff.mod }
		);
		expect(none.status).toBe(404);

		const tickets = await json<{
			facets: { groups: { count: number; key: string }[] };
			items: { number: number }[];
		}>(
			await call("GET", "/api/support/admin/tickets?status=all&limit=100", {
				user: staff.mod,
			})
		);
		expect(tickets.items.map((t) => t.number)).not.toContain(row.ticketNumber);
		// Applications and sponsorships both live in their own sections, so
		// the Applications group of the tickets page counts none of them.
		const group = tickets.facets.groups.find((g) => g.key === "applications");
		expect(group?.count ?? 0).toBe(0);
	});
});
