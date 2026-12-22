// How Outpost posts closed, for staff: both kinds of post per week by the
// owner's answer, the ones the site closed, and the "Other" texts.
import { beforeEach, expect, test } from "bun:test";

import type { CloseStats } from "@hype/contracts/trade-close-schema";
import { mongoose, Tf2TradePostModel, TradePostModel } from "@hype/db";
import { Hono } from "hono";

import { setupTestDb, testDbUrl } from "../../services/commerce/test-helpers";

process.env.DATABASE_URL = testDbUrl("trade-closes");
process.env.JOBS_ENABLED = "false";
const { onError } = await import("../../lib/http");
const { tradeClosesAdminRoutes } = await import("../admin/trade-closes");
const { closeStats, weekStart } = await import(
	"../../services/market/close-stats"
);

setupTestDb("trade-closes");

beforeEach(async () => {
	await Promise.all([
		TradePostModel.collection.deleteMany({}),
		Tf2TradePostModel.collection.deleteMany({}),
	]);
});

const WEEK = 7 * 86_400_000;
const NOW = new Date("2026-12-23T12:00:00.000Z");
const THIS_WEEK = new Date("2026-12-21T00:00:00.000Z");
const LAST_WEEK = new Date(THIS_WEEK.getTime() - 1000);

let seq = 0;
/** A closed post as stored; only what the counts read. */
const closed = (closedAt: Date, fields: Record<string, unknown>) => {
	seq += 1;
	return {
		_id: new mongoose.Types.ObjectId(),
		closedAt,
		closedReason: "owner",
		code: `code${seq}`,
		status: "closed",
		...fields,
	};
};

test("a week starts on Monday, UTC", () => {
	expect(weekStart(NOW)).toEqual(THIS_WEEK);
	expect(weekStart(THIS_WEEK)).toEqual(THIS_WEEK);
	expect(weekStart(LAST_WEEK).getTime()).toBe(THIS_WEEK.getTime() - WEEK);
});

test("counts both kinds of post per week, by answer or by why they closed", async () => {
	await TradePostModel.collection.insertMany([
		closed(THIS_WEEK, { soldVia: "titan_servers" }),
		closed(THIS_WEEK, {}),
		closed(LAST_WEEK, { closedReason: "expired" }),
		// Not counted: a moderator's close, one out of range, an open one.
		closed(THIS_WEEK, { closedReason: "staff" }),
		closed(new Date(THIS_WEEK.getTime() - 5 * WEEK), {}),
		closed(THIS_WEEK, { status: "open" }),
	]);
	await Tf2TradePostModel.collection.insertMany([
		closed(THIS_WEEK, { kind: "listing", soldVia: "titan_servers" }),
		closed(LAST_WEEK, { closedReason: "items_gone", kind: "listing" }),
		closed(THIS_WEEK, {
			kind: "classified",
			soldVia: "other",
			soldViaText: "a friend",
		}),
		// Closed before the question existed.
		closed(THIS_WEEK, { closedReason: undefined, kind: "listing" }),
	]);
	const stats = await closeStats(3, NOW);
	expect(stats.totals).toEqual({
		all: { expired: 1, items_gone: 1, other: 1, skipped: 1, titan_servers: 2 },
		tf2: { items_gone: 1, other: 1, titan_servers: 1 },
		titan: { expired: 1, skipped: 1, titan_servers: 1 },
	});
	expect(stats.weeks).toEqual([
		{
			counts: { other: 1, skipped: 1, titan_servers: 2 },
			total: 4,
			week: "2026-12-21",
		},
		{
			counts: { expired: 1, items_gone: 1 },
			total: 2,
			week: "2026-12-14",
		},
		{ counts: {}, total: 0, week: "2026-12-07" },
	]);
	expect(stats.other).toEqual([
		{ at: THIS_WEEK.toISOString(), source: "tf2", text: "a friend" },
	]);
});

const app = new Hono<import("../../lib/http").AppEnv>();
app.use(async (c, next) => {
	const role = c.req.header("x-test-role");
	c.set(
		"user",
		role
			? ({ id: "65f000000000000000000001", name: "staff", role } as never)
			: null
	);
	await next();
});
app.route("/api/admin", tradeClosesAdminRoutes);
app.onError(onError);

const get = (query = "", role?: string) =>
	app.request(`/api/admin/trade-closes${query}`, {
		headers: role ? { "x-test-role": role } : {},
	});

test("only admins read it, 12 weeks unless they ask for another number", async () => {
	expect((await get()).status).toBe(401);
	expect((await get("", "mod")).status).toBe(403);
	expect((await get("?weeks=27", "admin")).status).toBe(400);
	const res = await get("", "admin");
	expect(res.status).toBe(200);
	expect(((await res.json()) as CloseStats).weeks).toHaveLength(12);
	const four = await get("?weeks=4", "admin");
	expect(((await four.json()) as CloseStats).weeks).toHaveLength(4);
});
