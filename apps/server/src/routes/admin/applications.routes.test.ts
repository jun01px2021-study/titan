// Staff applications on the staff console (/admin/applications, #1363): who
// may list, add, edit and delete them, the cursor and filter checks, and what
// the old ticket links lead to. Its conversation is a record of its own
// (#1629); one that was not copied out of the tickets yet still works.
import { describe, expect, test } from "bun:test";
import type {
	ApplicationDetail,
	ApplicationListResponse,
} from "@hype/contracts/admin-applications";
import type { StaffPosition } from "@hype/contracts/staff-applications";
import type { TicketThread } from "@hype/contracts/support";
import {
	ApplicationMessageModel,
	ApplicationThreadModel,
	ServerLogModel,
	SupportReplyModel,
	SupportTicketModel,
	TICKET_STATUS,
} from "@hype/db";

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

	test("staff leave their own application to somebody else (#2184)", async () => {
		const applicant = await makeUser("mod", "Own Applicant");
		const refused = await add(applicant, "admin", applicant);
		expect(refused.status).toBe(403);
		expect(await codeOf(refused)).toBe("OWN_APPLICATION");
		const row = await json<ApplicationDetail>(await add(applicant, "admin"));
		const accept = (user: SessionUser) =>
			call("PATCH", `/api/admin/applications/${row.id}`, {
				body: { status: "accepted" },
				user,
			});
		const own = await accept(applicant);
		expect(own.status).toBe(403);
		expect(await codeOf(own)).toBe("OWN_APPLICATION");
		expect((await accept(staff.admin)).status).toBe(200);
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

describe("the conversation (#1629)", () => {
	const thread = async (user: SessionUser, number: number | null) =>
		await json<TicketThread>(
			await call(
				"GET",
				`/api/support${user === staff.mod ? "/admin" : ""}/tickets/${number}`,
				{ user }
			)
		);
	const ownNumbers = async (user: SessionUser) =>
		(
			await json<{ items: { number: number }[] }>(
				await call("GET", "/api/support/tickets", { user })
			)
		).items.map((t) => t.number);
	const reply = async (user: SessionUser, number: number | null) =>
		(
			await call(
				"POST",
				`/api/support${user === staff.mod ? "/admin" : ""}/tickets/${number}/replies`,
				{ body: { message: "One more thing" }, user }
			)
		).status;

	test("is kept outside the tickets; the player follows it there, staff go to the application", async () => {
		const applicant = await makeUser("user");
		const row = await json<ApplicationDetail>(await add(applicant));
		const number = row.ticketNumber;
		const kept = await ApplicationThreadModel.findOne({ number }).lean();
		expect(kept?.category).toBe("Moderator Application");
		expect(await SupportTicketModel.exists({ number })).toBeNull();

		expect((await thread(staff.mod, number)).ticket.section).toBe(
			`/admin/applications/${row.id}`
		);
		expect((await thread(applicant, number)).ticket.number).toBe(number ?? 0);
		expect(await ownNumbers(applicant)).toEqual([number ?? 0]);

		expect(await reply(staff.mod, number)).toBeLessThan(300);
		const messages = { ticketId: kept?._id };
		expect(await ApplicationMessageModel.countDocuments(messages)).toBe(1);
		expect(await SupportReplyModel.countDocuments(messages)).toBe(0);
	});

	test("an old application shows, opens and takes replies before its ticket is copied, and is listed once after", async () => {
		const applicant = await makeUser("user", "Old Applicant");
		const row = await json<ApplicationDetail>(await add(applicant));
		const number = row.ticketNumber;
		// As it was before the copy: the conversation is a support ticket.
		const old = await ApplicationThreadModel.collection.findOne({ number });
		if (!old) {
			throw new Error("no conversation");
		}
		await SupportTicketModel.collection.insertOne(old);
		await ApplicationThreadModel.collection.deleteOne({ number });

		const [listed] = (await list(`applicant=${applicant.steamId}`)).items;
		expect(listed?.id).toBe(row.id);
		const detail = await json<ApplicationDetail>(
			await call("GET", `/api/admin/applications/${row.id}`, {
				user: staff.mod,
			})
		);
		expect(detail.ticketNumber).toBe(number);
		expect(detail.answers).toEqual(row.answers);
		expect((await thread(staff.mod, number)).ticket.section).toBe(
			`/admin/applications/${row.id}`
		);
		expect(await ownNumbers(applicant)).toEqual([number ?? 0]);
		expect(await reply(applicant, number)).toBeLessThan(300);
		expect((await thread(applicant, number)).replies).toHaveLength(1);

		// Copied and then closed: the copy speaks, its old ticket is left alone.
		await ApplicationThreadModel.collection.insertOne(old);
		expect(await ownNumbers(applicant)).toEqual([number ?? 0]);
		const closed = await call(
			"POST",
			`/api/support/admin/tickets/${number}/close`,
			{ user: staff.mod }
		);
		expect(closed.status).toBeLessThan(300);
		expect((await thread(applicant, number)).ticket.status).toBe(
			TICKET_STATUS.closed
		);
		const ticket = await SupportTicketModel.findOne({ number }).lean();
		expect(ticket?.status).not.toBe(TICKET_STATUS.closed);
	});

	test("one whose application was deleted stays with the player, and staff read it on the ticket page", async () => {
		const applicant = await makeUser("user");
		const row = await json<ApplicationDetail>(await add(applicant));
		const res = await call("DELETE", `/api/admin/applications/${row.id}`, {
			body: { reason: "Sent twice" },
			user: staff.admin,
		});
		expect(res.status).toBe(200);
		const { ticket } = await thread(staff.mod, row.ticketNumber);
		expect(ticket.section).toBeNull();
		expect(ticket.status).toBe(TICKET_STATUS.closed);
		expect(await ownNumbers(applicant)).toEqual([row.ticketNumber ?? 0]);
	});
});
