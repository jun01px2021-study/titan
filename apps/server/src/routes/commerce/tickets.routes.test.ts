// Reward tickets end to end: staff approvals grant once per report or
// workshop item, reversals claw back (never below 0, shortfall recorded),
// redeeming buys Titan+ only (never gems or credits) and spends atomically,
// and only staff approve, grant or change the settings. Tickets are a currency
// of the shared wallet and ledger; their old ledger moves in once (#1827).
import { afterAll, beforeAll, describe, expect, test } from "bun:test";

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
	IdempotencyRecordModel,
	LedgerEntryModel,
	mongoose,
	NotificationModel,
	PlayerReportModel,
	PLUS_LIFETIME,
	ProfileModel,
	RewardTicketEntryModel,
	RewardTicketGrantModel,
	RewardTicketSettingsModel,
	ServerLogModel,
	SupportTicketModel,
	UserModel,
	WorkshopSubmissionModel,
} = await import("@hype/db");
const { routeHarness } = await import("../../testing/route-harness");
const { createTestClient } = await import("../../testing/test-client");
const { moveAllOldTickets } = await import(
	"../../services/reward-tickets/history"
);
const { settleByVote } = await import("../../testing/staff-vote");

const { app, makeUser, origin } = await routeHarness();
const call = createTestClient(app, { origin });

type Player = Awaited<ReturnType<typeof makeUser>>;
let player: Player;
let other: Player;
let mod: Player;
let admin: Player;
let seq = 9000;
const REMOVED_LOG = /removed 2 reward tickets/;

const oid = (id: string) => new mongoose.Types.ObjectId(id);
const json = async <T>(res: Response) => (await res.json()) as T;
const codeOf = async (res: Response) =>
	(await json<{ error: { code: string } }>(res)).error.code;
const balanceOf = async (user: Player) =>
	(await ProfileModel.findOne({ userId: oid(user.id) }).lean())?.tickets ?? 0;
/** The player's ticket rows of the shared ledger, oldest first. */
const rowsOf = (user: Player, reason?: string) =>
	LedgerEntryModel.find({
		currency: "tickets",
		userId: oid(user.id),
		...(reason ? { reason } : {}),
	})
		.sort({ createdAt: 1, _id: 1 })
		.lean();

async function reportTicket(by: Player, refType: "bug" | "player" = "player") {
	seq += 1;
	const records = refType === "bug" ? BugReportModel : PlayerReportModel;
	await records.create({
		category: refType === "bug" ? "Bug Report" : "Player Report",
		number: seq,
		ref: { id: "x", type: refType },
		subject: "Report",
		userId: oid(by.id),
	});
	return seq;
}
const approve = (n: number, user: Player, key?: string) =>
	call("POST", `/api/support/admin/tickets/${n}/report/approve`, {
		body: {},
		key,
		user,
	});
const reverse = (n: number, user: Player) =>
	call("POST", `/api/support/admin/tickets/${n}/report/reverse`, {
		body: { reason: "approved by mistake" },
		user,
	});
const redeem = (user: Player, body = { cost: 10, days: 7 }, key?: string) =>
	call("POST", "/api/commerce/tickets/redeem", { body, key, user });
const adjust = (
	user: Player,
	target: Player,
	amount: number,
	currency = "tickets"
) =>
	call("POST", `/api/admin/users/${target.id}/balance`, {
		body: { amount, currency, note: "test adjustment" },
		user,
	});

beforeAll(async () => {
	await resetTestDatabase();
	await Promise.all(
		[
			UserModel,
			ProfileModel,
			IdempotencyRecordModel,
			ServerLogModel,
			NotificationModel,
			BugReportModel,
			PlayerReportModel,
			SupportTicketModel,
			WorkshopSubmissionModel,
			LedgerEntryModel,
			RewardTicketEntryModel,
			RewardTicketGrantModel,
			RewardTicketSettingsModel,
		].map((m) => m.init())
	);
	player = await makeUser("tickets-player");
	other = await makeUser("tickets-other");
	mod = await makeUser("tickets-mod", "mod");
	admin = await makeUser("tickets-admin", "admin");
	await ProfileModel.updateOne(
		{ userId: oid(player.id) },
		{ $set: { credits: 500, gems: 1000 } }
	);
}, 60_000);

afterAll(async () => {
	await clearTestDatabase();
	await mongoose.disconnect();
}, 60_000);

describe("earning on approved reports", () => {
	test("a signed-out player and a player cannot approve (401/403)", async () => {
		const n = await reportTicket(player);
		expect(
			(
				await call("POST", `/api/support/admin/tickets/${n}/report/approve`, {
					body: {},
				})
			).status
		).toBe(401);
		expect((await approve(n, other)).status).toBe(403);
		expect(await balanceOf(player)).toBe(0);
	});

	test("approving grants the default 1 ticket once, re-approving never double-grants", async () => {
		const n = await reportTicket(player);
		const res = await approve(n, mod);
		expect(res.status).toBe(200);
		const body = await json<{ approved: boolean; tickets: number }>(res);
		expect(body).toMatchObject({ approved: true, tickets: 1 });
		expect(await balanceOf(player)).toBe(1);
		const again = await approve(n, admin);
		expect(again.status).toBe(409);
		expect(await codeOf(again)).toBe("ALREADY_APPROVED");
		// The same request replayed (same Idempotency-Key) is a replay, not a grant.
		const n2 = await reportTicket(player, "bug");
		const replayKey = crypto.randomUUID();
		await approve(n2, mod, replayKey);
		await approve(n2, mod, replayKey);
		expect(await balanceOf(player)).toBe(2);
		expect(await rowsOf(player, "report.approved")).toHaveLength(2);
	});

	test("an old bug ticket that was not copied, without a ref, counts as a report", async () => {
		const author = await makeUser("tickets-legacy-bug");
		seq += 1;
		await SupportTicketModel.create({
			category: "Server Bug",
			number: seq,
			subject: "Server crash",
			userId: oid(author.id),
		});
		const res = await approve(seq, mod);
		expect(res.status).toBe(200);
		expect(await balanceOf(author)).toBe(1);
	});

	test("staff cannot approve their own report", async () => {
		const n = await reportTicket(mod);
		const res = await approve(n, mod);
		expect(res.status).toBe(403);
		expect(await balanceOf(mod)).toBe(0);
	});

	test("reversing claws the tickets back; approving again grants again", async () => {
		const n = await reportTicket(other);
		await approve(n, mod);
		expect(await balanceOf(other)).toBe(1);
		const res = await reverse(n, mod);
		expect(res.status).toBe(200);
		expect(await json<{ tickets: number }>(res)).toMatchObject({ tickets: 1 });
		expect(await balanceOf(other)).toBe(0);
		expect((await reverse(n, mod)).status).toBe(409);
		await approve(n, mod);
		expect(await balanceOf(other)).toBe(1);
	});

	test("a clawback never takes the balance below 0 and records the shortfall", async () => {
		const target = await makeUser("tickets-spent");
		const n = await reportTicket(target);
		await approve(n, mod);
		await ProfileModel.updateOne(
			{ userId: oid(target.id) },
			{ $set: { tickets: 0 } }
		);
		await reverse(n, mod);
		expect(await balanceOf(target)).toBe(0);
		const [last] = await rowsOf(target, "report.reversed");
		expect(last).toMatchObject({
			balanceAfter: 0,
			delta: 0,
			meta: { note: "approved by mistake", shortfall: 1 },
			refId: String(n),
			refType: "report",
		});
	});
});

describe("earning on accepted workshop items", () => {
	test("accepting grants 3 tickets once; a mod closing it claws them back", async () => {
		// An item the shop can sell as it is, or accepting it is refused (#1330).
		const doc = await WorkshopSubmissionModel.create({
			itemDescription: "A hat.",
			itemFunction: "E7B53B",
			itemImage: "https://img.example/hat.png",
			itemName: "Name Tag: Hat",
			itemPrice: 42_000,
			itemRarity: "Rare",
			itemType: "Name Tag",
			title: "Hat",
			type: "Item",
			userId: oid(other.id),
		});
		const before = await balanceOf(other);
		const path = `/api/workshop/submissions/${doc._id}`;
		await settleByVote(String(doc._id));
		expect(await balanceOf(other)).toBe(before + 3);
		const closed = await call("POST", `${path}/close`, {
			body: { reason: "Duplicate of another item" },
			user: mod,
		});
		expect(closed.status).toBe(200);
		expect(await balanceOf(other)).toBe(before);
	});

	test("a player cannot accept workshop items", async () => {
		const doc = await WorkshopSubmissionModel.create({
			title: "Hat 2",
			type: "Item",
			userId: oid(other.id),
		});
		const res = await call(
			"POST",
			`/api/admin/workshop-reviews/${doc._id}/vote`,
			{
				body: { choice: "accept", reason: "I like this hat.", revision: 1 },
				user: player,
			}
		);
		expect(res.status).toBe(403);
	});
});

describe("redeeming for Titan+", () => {
	test("short of tickets: 409 INSUFFICIENT_TICKETS and nothing changes", async () => {
		const res = await redeem(player);
		expect(res.status).toBe(409);
		expect(await codeOf(res)).toBe("INSUFFICIENT_TICKETS");
	});

	test("10 tickets buy 7 days of Titan+, never gems or credits", async () => {
		await adjust(admin, player, 18);
		expect(await balanceOf(player)).toBe(20);
		const res = await redeem(player);
		expect(res.status).toBe(200);
		const body = await json<{ balance: number; plusUntil: string }>(res);
		expect(body.balance).toBe(10);
		const profile = await ProfileModel.findOne({
			userId: oid(player.id),
		}).lean<{
			credits?: number;
			gems?: number;
			plusUntil?: Date;
		}>();
		expect(profile?.gems).toBe(1000);
		expect(profile?.credits).toBe(500);
		const days =
			((profile?.plusUntil?.getTime() ?? 0) - Date.now()) / 86_400_000;
		expect(days).toBeGreaterThan(6.9);
		expect(days).toBeLessThan(7.1);
	});

	test("double-click: concurrent redemptions never spend more than the balance", async () => {
		expect(await balanceOf(player)).toBe(10);
		const results = await Promise.all([redeem(player), redeem(player)]);
		const ok = results.filter((r) => r.status === 200).length;
		expect(ok).toBe(1);
		expect(await balanceOf(player)).toBe(0);
		expect(await rowsOf(player, "redeem.plus")).toHaveLength(2);
	});

	test("the same request replayed spends once", async () => {
		await adjust(admin, player, 10);
		const key = crypto.randomUUID();
		const [a, b] = [
			await redeem(player, undefined, key),
			await redeem(player, undefined, key),
		];
		expect(a.status).toBe(200);
		expect(b.status).toBe(200);
		expect(await balanceOf(player)).toBe(0);
	});

	test("lifetime Titan+ is refused, never charged", async () => {
		const lifer = await makeUser("tickets-lifetime");
		await ProfileModel.updateOne(
			{ userId: oid(lifer.id) },
			{ $set: { plusUntil: PLUS_LIFETIME } }
		);
		await adjust(admin, lifer, 10);
		const summary = await call("GET", "/api/commerce/tickets", { user: lifer });
		expect(await json<{ plusLifetime: boolean }>(summary)).toMatchObject({
			plusLifetime: true,
		});
		const res = await redeem(lifer);
		expect(res.status).toBe(409);
		expect(await codeOf(res)).toBe("PLUS_LIFETIME");
		expect(await balanceOf(lifer)).toBe(10);
	});

	test("a stale price is refused, never charged", async () => {
		await adjust(admin, player, 10);
		const res = await redeem(player, { cost: 5, days: 7 });
		expect(res.status).toBe(409);
		expect(await codeOf(res)).toBe("PRICE_CHANGED");
		expect(await balanceOf(player)).toBe(10);
	});

	test("there is no route that turns tickets into gems or credits", async () => {
		for (const path of [
			"/api/commerce/tickets/exchange",
			"/api/commerce/tickets/convert",
		]) {
			// biome-ignore lint/performance/noAwaitInLoops: two probes
			const res = await call("POST", path, {
				body: { currency: "gems" },
				user: player,
			});
			expect(res.status).toBe(404);
		}
		const res = await call("POST", "/api/commerce/tickets/redeem", {
			body: { cost: 10, currency: "gems", days: 7 },
			user: player,
		});
		const profile = await ProfileModel.findOne({
			userId: oid(player.id),
		}).lean<{
			gems?: number;
		}>();
		expect(res.status).toBe(200);
		expect(profile?.gems).toBe(1000);
	});
});

describe("staff tools", () => {
	test("only admins grant, remove or change settings", async () => {
		expect((await adjust(player, other, 5)).status).toBe(403);
		expect((await adjust(mod, other, 5)).status).toBe(403);
		// Admins grant tickets; every other balance is for a root admin.
		expect((await adjust(admin, other, 5, "credits")).status).toBe(403);
		expect((await adjust(admin, other, 5, "gems")).status).toBe(403);
		const put = (user: Player) =>
			call("PUT", "/api/admin/tickets/settings", {
				body: {
					perReport: 2,
					perWorkshop: 5,
					reason: "new rates",
					redeemCost: 12,
					redeemDays: 7,
				},
				user,
			});
		expect((await put(player)).status).toBe(403);
		expect((await put(mod)).status).toBe(403);
		const res = await put(admin);
		expect(res.status).toBe(200);
		expect(await json(res)).toMatchObject({ perReport: 2, redeemCost: 12 });
		const summary = await json<{ settings: { redeemCost: number } }>(
			await call("GET", "/api/commerce/tickets", { user: player })
		);
		expect(summary.settings.redeemCost).toBe(12);
	});

	test("a grant is capped, a removal never goes below 0 and is logged", async () => {
		expect((await adjust(admin, other, 1001)).status).toBe(400);
		const before = await balanceOf(other);
		expect((await adjust(admin, other, 2)).status).toBe(200);
		expect(await balanceOf(other)).toBe(before + 2);
		expect((await adjust(admin, other, -(before + 5))).ok).toBe(false);
		expect(await balanceOf(other)).toBe(before + 2);
		expect((await adjust(admin, other, -2)).status).toBe(200);
		expect(await balanceOf(other)).toBe(before);
		const log = await ServerLogModel.findOne({ message: REMOVED_LOG }).lean();
		expect(log).not.toBeNull();
	});

	test("the shared ledger lists every change, newest first", async () => {
		const res = await call(
			"GET",
			"/api/commerce/ledger?currency=tickets&limit=50",
			{ user: player }
		);
		expect(res.status).toBe(200);
		const { items } = await json<{
			items: { balanceAfter: number; currency: string; reason: string }[];
		}>(res);
		expect(items.length).toBeGreaterThan(3);
		expect(items.every((item) => item.currency === "tickets")).toBe(true);
		expect(items[0]?.balanceAfter).toBe(await balanceOf(player));
	});
});

describe("moving the old ticket ledger", () => {
	const day = (n: number) => new Date(Date.UTC(2026, 10, n));
	const oldRow = (
		user: Player,
		delta: number,
		balanceAfter: number,
		n: number
	) =>
		RewardTicketEntryModel.create({
			balanceAfter,
			createdAt: day(n),
			delta,
			reason: delta < 0 ? "redeem.plus" : "workshop.accepted",
			refType: delta < 0 ? "plus" : "workshop",
			userId: oid(user.id),
		});

	test("rows keep their ids, dates and balances, and move once", async () => {
		const holder = await makeUser("tickets-old-holder");
		const old = [
			await oldRow(holder, 9, 9, 1),
			await oldRow(holder, 3, 12, 2),
			await oldRow(holder, -10, 2, 3),
		];
		expect(await moveAllOldTickets()).toEqual({
			entries: 3,
			players: 1,
			tickets: 2,
		});
		const shape = (row: {
			_id: unknown;
			balanceAfter?: number | null;
			createdAt?: Date | null;
			delta: number;
			reason: string;
		}) => [
			String(row._id),
			row.balanceAfter,
			row.createdAt?.getTime(),
			row.delta,
			row.reason,
		];
		expect((await rowsOf(holder)).map(shape)).toEqual(old.map(shape));
		expect(await balanceOf(holder)).toBe(2);
		expect(await moveAllOldTickets()).toEqual({
			entries: 0,
			players: 0,
			tickets: 0,
		});
		expect(await rowsOf(holder)).toHaveLength(3);
		expect(await balanceOf(holder)).toBe(2);
	});

	test("a grant before the job ran moves the player's history first", async () => {
		const holder = await makeUser("tickets-old-late");
		await oldRow(holder, 5, 5, 4);
		await adjust(admin, holder, 1);
		expect(await balanceOf(holder)).toBe(6);
		// A row the old version still wrote goes behind the newest one.
		await oldRow(holder, 3, 8, 5);
		await moveAllOldTickets();
		const rows = await rowsOf(holder);
		expect(rows.map((row) => row.balanceAfter)).toEqual([5, 6, 9]);
		expect(await balanceOf(holder)).toBe(9);
	});
});
