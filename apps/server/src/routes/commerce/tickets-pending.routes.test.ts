// GET /api/commerce/tickets lists what waits for staff: open reports without
// an approval and Workshop submissions in review, with the tickets they could
// bring; decided, closed and other players' rows never show.
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import type { RewardTicketSummary } from "@hype/contracts/reward-tickets";

import {
	clearTestDatabase,
	resetTestDatabase,
	SERVER_TEST_DB_URL,
} from "../../testing/db";

process.env.DATABASE_URL = SERVER_TEST_DB_URL;
process.env.JOBS_ENABLED = "false";
process.env.GAME_REV_WATCHER = "false";

const {
	BugReportModel,
	mongoose,
	PlayerReportModel,
	RewardTicketGrantModel,
	TICKET_STATUS,
	WorkshopSubmissionModel,
} = await import("@hype/db");
const { routeHarness } = await import("../../testing/route-harness");
const { createTestClient } = await import("../../testing/test-client");

const { app, makeUser, origin } = await routeHarness();
const call = createTestClient(app, { origin });

type Player = Awaited<ReturnType<typeof makeUser>>;
let player: Player;
let other: Player;

const oid = (id: string) => new mongoose.Types.ObjectId(id);
const pendingOf = async (user: Player) => {
	const res = await call("GET", "/api/commerce/tickets", { user });
	expect(res.status).toBe(200);
	return ((await res.json()) as RewardTicketSummary).pending;
};
const day = (n: number) => new Date(Date.UTC(2026, 11, n));

const report = (
	number: number,
	by: Player,
	more: Record<string, unknown> = {}
) =>
	PlayerReportModel.create({
		category: "Player Report",
		createdAt: day(number - 9100),
		number,
		ref: { id: "x", type: "player" },
		subject: `Report ${number}`,
		userId: oid(by.id),
		...more,
	});
const item = (title: string, n: number, more: Record<string, unknown> = {}) =>
	WorkshopSubmissionModel.create({
		createdAt: day(n),
		title,
		type: "Item",
		userId: oid(player.id),
		...more,
	});

beforeAll(async () => {
	await resetTestDatabase();
	player = await makeUser("pending-player");
	other = await makeUser("pending-other");
}, 60_000);

afterAll(async () => {
	await clearTestDatabase();
});

describe("what waits for staff", () => {
	test("nothing sent in: an empty list", async () => {
		expect(await pendingOf(player)).toEqual({
			items: [],
			tickets: 0,
			total: 0,
		});
	});

	test("open reports and items in review show, newest first", async () => {
		await report(9101, player);
		await BugReportModel.create({
			category: "Bug Report",
			createdAt: day(2),
			number: 9102,
			ref: { id: "x", type: "bug" },
			status: TICKET_STATUS.supportReply,
			subject: "Doors stay shut",
			userId: oid(player.id),
		});
		const hat = await item("Hat", 3);
		// Decided, closed, removed or somebody else's: none of these wait.
		await report(9104, player, { status: TICKET_STATUS.closed });
		await report(9105, player);
		await RewardTicketGrantModel.create({
			active: true,
			amount: 1,
			source: "report",
			sourceId: "9105",
			userId: oid(player.id),
		});
		await report(9106, other);
		await item("Accepted", 7, { result: "accepted" });
		await item("Removed", 8, { deleted: true });

		const pending = await pendingOf(player);
		expect(pending).toMatchObject({ tickets: 5, total: 3 });
		expect(
			pending.items.map(({ href, kind, replied, tickets }) => ({
				href,
				kind,
				replied,
				tickets,
			}))
		).toEqual([
			{
				href: `/workshop/${hat._id}`,
				kind: "workshop",
				replied: false,
				tickets: 3,
			},
			{ href: "/tickets/9102", kind: "bug", replied: true, tickets: 1 },
			{ href: "/tickets/9101", kind: "report", replied: false, tickets: 1 },
		]);
	});

	test("five rows show, the totals count every one", async () => {
		await Promise.all([9110, 9111, 9112].map((n) => report(n, player)));
		const pending = await pendingOf(player);
		expect(pending.items).toHaveLength(5);
		expect(pending).toMatchObject({ tickets: 8, total: 6 });
	});
});
