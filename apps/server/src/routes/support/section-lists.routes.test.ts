// Titanium requests and server orders on the staff console (#1629), end to end
// through the app: only staff read them, each list holds its own kind, the
// filters and cursor paging, and where an old ticket link leads.
import { describe, expect, test } from "bun:test";
import type { TicketThread } from "@hype/contracts/support";
import type { SectionListResponse } from "@hype/contracts/support-sections";
import { TICKET_STATUS } from "@hype/db";

import { storeOf } from "../../services/support/cases";
import type { SessionUser } from "../../testing/session-users";
import { loadParityAdminSuite } from "../admin/parity-admin.fixtures";

const { call, makeUser, staff } = await loadParityAdminSuite();

const TITANIUM = "/api/support/admin/titanium-requests";
const ORDERS = "/api/support/admin/server-orders";
const TITANIUM_CATEGORY = "Request for Titanium Item";

let asker: SessionUser | undefined;

/** The player who asks, made after the suite has emptied the database. */
async function player(): Promise<SessionUser> {
	asker ??= await makeUser("user", "asker");
	return asker;
}

let nextNumber = 9500;

async function record(category: string, fields: Record<string, unknown> = {}) {
	nextNumber += 1;
	const doc = await storeOf(category).records.create({
		message: "Please",
		number: nextNumber,
		status: TICKET_STATUS.open,
		subject: `Section test ${nextNumber}`,
		userId: (await player()).id,
		...fields,
		category,
	});
	return doc.number;
}

async function list(path: string, query: string) {
	const res = await call("GET", `${path}?${query}`, { user: staff.mod });
	expect(res.status).toBe(200);
	return (await res.json()) as SectionListResponse;
}

const numbersOf = (page: SectionListResponse) =>
	page.items.map((row) => row.number);

describe("Titanium requests and server orders (#1629)", () => {
	test("players and signed-out visitors get neither list", async () => {
		const user = await player();
		for (const path of [TITANIUM, ORDERS]) {
			// biome-ignore lint/performance/noAwaitInLoops: one request at a time
			expect((await call("GET", path)).status).toBe(401);
			expect((await call("GET", path, { user })).status).toBe(403);
			expect((await call("GET", path, { user: staff.mod })).status).toBe(200);
		}
	});

	test("each list holds its own kind", async () => {
		const q = "q=Quoll";
		const subject = "Quoll";
		const titanium = await record(TITANIUM_CATEGORY, { subject });
		const sponsor = await record("Sponsor Order", { subject });
		const startup = await record("Startup Order", { subject });
		await record("General", { subject });
		expect(numbersOf(await list(TITANIUM, q))).toEqual([titanium]);
		expect(numbersOf(await list(ORDERS, q))).toEqual([startup, sponsor]);
		const [row] = (await list(TITANIUM, q)).items;
		expect(row?.player.id).toBe((await player()).id);
		expect(row?.category).toBe(TITANIUM_CATEGORY);
	});

	test("filters: status, search and sort", async () => {
		const subject = "Dunnart";
		const first = await record("Sponsor Order", { subject });
		const closed = await record("Sponsor Order", {
			status: TICKET_STATUS.closed,
			subject,
		});
		const last = await record("Startup Order", { subject });
		const q = "q=Dunnart";
		expect(numbersOf(await list(ORDERS, q))).toEqual([last, first]);
		expect(numbersOf(await list(ORDERS, `${q}&status=closed`))).toEqual([
			closed,
		]);
		expect(
			numbersOf(await list(ORDERS, `${q}&status=all&sort=oldest`))
		).toEqual([first, closed, last]);
		expect(numbersOf(await list(ORDERS, `q=${first}`))).toEqual([first]);
	});

	test("cursor paging walks every row once, then ends", async () => {
		const subject = "Bettong";
		const made: number[] = [];
		for (let i = 0; i < 3; i += 1) {
			// biome-ignore lint/performance/noAwaitInLoops: the rows must be made in order
			made.push(await record(TITANIUM_CATEGORY, { subject }));
		}
		const one = await list(TITANIUM, `q=${subject}&limit=2`);
		expect(one.nextCursor).not.toBeNull();
		const two = await list(
			TITANIUM,
			`q=${subject}&limit=2&cursor=${one.nextCursor}`
		);
		expect(two.nextCursor).toBeNull();
		expect([...numbersOf(one), ...numbersOf(two)]).toEqual(made.reverse());
		const bad = await call("GET", `${TITANIUM}?cursor=nonsense`, {
			user: staff.mod,
		});
		expect(bad.status).toBe(400);
	});

	test.each([
		[TITANIUM_CATEGORY, "/admin/titanium/requests"],
		["Sponsor Order", "/admin/sponsorships/orders"],
		["Startup Order", "/admin/sponsorships/orders"],
		["Map Request (Map Update)", "/admin/servers/maps/requests"],
	])("an old ticket link of %s leads to %s", async (category, path) => {
		const n = await record(category);
		const res = await call("GET", `/api/support/admin/tickets/${n}`, {
			user: staff.mod,
		});
		expect(res.status).toBe(200);
		const { ticket } = (await res.json()) as TicketThread;
		expect(ticket.section).toBe(`${path}/${n}`);
	});
});
