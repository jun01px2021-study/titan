// Coloured gems end to end (#184): the daily limit up to midnight UTC, one
// thing done pays once, 3 of one colour for 1 of another, two purchases at
// once, and no way from them to gems, credits, Lucky Coins or a trade.
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import {
	COLOURED_GEM_CURRENCIES,
	COLOURED_GEMS,
} from "@hype/contracts/coloured-gem-rules";
import type {
	ColouredGemChange,
	ColouredGemSpend,
	ColouredGemSummary,
} from "@hype/contracts/coloured-gems";

import {
	clearTestDatabase,
	resetTestDatabase,
	SERVER_TEST_DB_URL,
} from "../../testing/db";

process.env.DATABASE_URL = SERVER_TEST_DB_URL;
process.env.JOBS_ENABLED = "false";
process.env.GAME_REV_WATCHER = "false";

const { FlairUnlockModel, LedgerEntryModel, mongoose, ProfileModel } =
	await import("@hype/db");
const { routeHarness } = await import("../../testing/route-harness");
const { createTestClient } = await import("../../testing/test-client");
const { earnColouredGems } = await import("../../services/coloured-gems/earn");
const { colouredGemSummary } = await import(
	"../../services/coloured-gems/wallet"
);
const { runSiteAction } = await import("../../services/game/core/site-ctx");

const { app, makeUser, origin } = await routeHarness();
const call = createTestClient(app, { origin, prefix: "/api/commerce" });

type Player = Awaited<ReturnType<typeof makeUser>>;
const oid = (id: string) => new mongoose.Types.ObjectId(id);
const json = async <T>(res: Response) => (await res.json()) as T;
const codeOf = async (res: Response) =>
	(await json<{ error: { code: string } }>(res)).error.code;

const NORMAL = { credits: 700, gems: 50, luckycoins: 8, tickets: 3 };
async function makePlayer(coloured: Record<string, number> = {}) {
	const user = await makeUser();
	await ProfileModel.updateOne(
		{ userId: oid(user.id) },
		{ $set: { ...NORMAL, ...coloured } }
	);
	return user;
}
const profileOf = (user: Player) =>
	ProfileModel.findOne({ userId: oid(user.id) }).lean();
const rowsOf = (user: Player, reason: string) =>
	LedgerEntryModel.find({ reason, userId: oid(user.id) }).lean();

const earn = (
	user: Player,
	now: string,
	id: string = String(new mongoose.Types.ObjectId())
) =>
	earnColouredGems({
		now: new Date(now),
		ref: { id, type: "Test" },
		source: "contract",
		userId: oid(user.id),
	});
const change = (user: Player, body: object, key?: string) =>
	call("POST", "/coloured-gems/change", { body, key, user });
const [LOOK, OTHER_LOOK] = COLOURED_GEMS.red.items as [
	{ id: string; price: number },
	{ id: string; price: number },
];
const spend = (user: Player, look = LOOK, key?: string) =>
	call("POST", "/coloured-gems/spend", {
		body: { itemId: look.id, price: look.price },
		key,
		user,
	});

beforeAll(async () => {
	await resetTestDatabase();
	await Promise.all(
		Object.values(mongoose.models).map((model) => model.init())
	);
}, 120_000);

afterAll(async () => {
	await clearTestDatabase();
	await mongoose.disconnect();
}, 60_000);

describe("earning", () => {
	test("up to the daily limit, and again after midnight UTC", async () => {
		const user = await makePlayer();
		const { dailyLimit } = COLOURED_GEMS.yellow;
		const evening = "2026-12-24T23:59:58.000Z";
		for (const paid of [5, 5, 5, 0]) {
			// biome-ignore lint/performance/noAwaitInLoops: one after the other
			expect(await earn(user, evening)).toBe(paid);
		}
		const yellow = async (now: string) =>
			(await colouredGemSummary(user, new Date(now))).colours.find(
				({ colour }) => colour === "yellow"
			);
		expect(await yellow(evening)).toMatchObject({
			balance: dailyLimit,
			earnedToday: dailyLimit,
		});
		const midnight = "2026-12-25T00:00:00.000Z";
		expect(await yellow(midnight)).toMatchObject({ earnedToday: 0 });
		expect(await earn(user, midnight)).toBe(5);
		expect((await profileOf(user))?.yellowgems).toBe(dailyLimit + 5);
		expect(await rowsOf(user, "coloured-gems.earn.contract")).toHaveLength(4);
	});

	test("one thing done pays once, also when it is reported twice at once", async () => {
		const user = await makePlayer();
		const now = "2026-12-24T12:00:00.000Z";
		const paid = await Promise.all([
			earn(user, now, "run-1"),
			earn(user, now, "run-1"),
		]);
		expect(paid.sort()).toEqual([0, 5]);
		expect(await earn(user, now, "run-1")).toBe(0);
		expect((await profileOf(user))?.yellowgems).toBe(5);
	});

	test("four at once stop at the limit together", async () => {
		const user = await makePlayer();
		const now = "2026-12-24T12:00:00.000Z";
		const paid = await Promise.all([1, 2, 3, 4].map(() => earn(user, now)));
		expect(paid.reduce((sum, n) => sum + n, 0)).toBe(15);
		expect((await profileOf(user))?.yellowgems).toBe(15);
	});

	test("the reward kernel pays the colour of what was done, and nothing else", async () => {
		const user = await makePlayer();
		const grant = (reason: string) =>
			runSiteAction(
				{
					ledgerRef: { id: oid(user.id), type: "Test" },
					type: "site.test",
					userId: user.id,
				},
				(ctx) => ctx.rewards.grant(oid(user.id), [], { reason })
			);
		await grant("mvmRating");
		await grant("groupquests.completed");
		await grant("casino.duel.win");
		await grant("contracts.turnIn");
		expect(await profileOf(user)).toMatchObject({
			...NORMAL,
			greengems: 3,
			redgems: 3,
		});
		expect((await profileOf(user))?.yellowgems ?? 0).toBe(0);
	});
});

describe("changing colours", () => {
	test("3 of one become 1 of another, once per request, outside the limit", async () => {
		const user = await makePlayer({ redgems: 10 });
		const key = crypto.randomUUID();
		const body = { amount: 2, from: "red", to: "blue" };
		const first = await change(user, body, key);
		expect(first.status).toBe(200);
		expect(await json<ColouredGemChange>(first)).toEqual({
			fromBalance: 4,
			got: 2,
			spent: 6,
			toBalance: 2,
		});
		expect((await change(user, body, key)).status).toBe(200);
		expect(await profileOf(user)).toMatchObject({
			...NORMAL,
			bluegems: 2,
			redgems: 4,
		});
		const summary = await json<ColouredGemSummary>(
			await call("GET", "/coloured-gems", { user })
		);
		expect(summary.colours.every(({ earnedToday }) => earnedToday === 0)).toBe(
			true
		);
	});

	test("too few, the same colour, another currency: refused, nothing moves", async () => {
		const user = await makePlayer({ redgems: 5 });
		const short = await change(user, { amount: 2, from: "red", to: "blue" });
		expect(short.status).toBe(409);
		expect(await codeOf(short)).toBe("INSUFFICIENT_COLOURED_GEMS");
		for (const body of [
			{ amount: 1, from: "red", to: "red" },
			{ amount: 1, from: "red", to: "gems" },
			{ amount: 1, from: "red", to: "credits" },
			{ amount: 1, from: "red", to: "luckycoins" },
			{ amount: 1, from: "gems", to: "red" },
			{ amount: -1, from: "red", to: "blue" },
			{ amount: 0.5, from: "red", to: "blue" },
		]) {
			// biome-ignore lint/performance/noAwaitInLoops: one attempt at a time
			expect((await change(user, body)).status).toBe(400);
		}
		expect(await profileOf(user)).toMatchObject({ ...NORMAL, redgems: 5 });
	});

	test("two changes at once never spend more than there is", async () => {
		const user = await makePlayer({ redgems: 3 });
		const body = { amount: 1, from: "red", to: "green" };
		const results = await Promise.all([change(user, body), change(user, body)]);
		expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
		expect(await profileOf(user)).toMatchObject({ greengems: 1, redgems: 0 });
	});
});

describe("buying a look", () => {
	test("two purchases at once pay once and give one look", async () => {
		const user = await makePlayer({ redgems: LOOK.price * 2 });
		const results = await Promise.all([spend(user), spend(user)]);
		expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
		expect(await profileOf(user)).toMatchObject({
			...NORMAL,
			redgems: LOOK.price,
		});
		const { steamId } = user;
		expect(await FlairUnlockModel.countDocuments({ steamId })).toBe(1);
		expect(await rowsOf(user, "coloured-gems.spend")).toHaveLength(1);
		const summary = await json<ColouredGemSummary>(
			await call("GET", "/coloured-gems", { user })
		);
		expect(summary.owned).toEqual([LOOK.id]);
	});

	test("two different looks at once with gems for one: one is bought", async () => {
		const user = await makePlayer({ redgems: OTHER_LOOK.price });
		const results = await Promise.all([spend(user), spend(user, OTHER_LOOK)]);
		expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
		expect((await profileOf(user))?.redgems).toBeGreaterThanOrEqual(0);
		const { steamId } = user;
		expect(await FlairUnlockModel.countDocuments({ steamId })).toBe(1);
	});

	test("the same request sent again answers the first purchase", async () => {
		const user = await makePlayer({ redgems: LOOK.price * 2 });
		const key = crypto.randomUUID();
		const first = await json<ColouredGemSpend>(await spend(user, LOOK, key));
		expect(first).toEqual({
			balance: LOOK.price,
			colour: "red",
			itemId: LOOK.id,
			price: LOOK.price,
		});
		const again = await spend(user, LOOK, key);
		expect(again.status).toBe(200);
		expect(await json<ColouredGemSpend>(again)).toEqual(first);
		expect((await profileOf(user))?.redgems).toBe(LOOK.price);
	});

	test("too few gems, an old price and a look no colour buys are refused", async () => {
		const user = await makePlayer({ gems: 10_000, redgems: LOOK.price - 1 });
		const short = await spend(user);
		expect(short.status).toBe(409);
		expect(await codeOf(short)).toBe("INSUFFICIENT_COLOURED_GEMS");
		const old = await spend(user, { ...LOOK, price: 1 });
		expect(old.status).toBe(409);
		expect(await codeOf(old)).toBe("PRICE_CHANGED");
		const other = await spend(user, { id: "hat-party", price: 1 });
		expect(other.status).toBe(404);
		// Normal gems never pay for it either.
		expect(await profileOf(user)).toMatchObject({
			gems: 10_000,
			redgems: LOOK.price - 1,
		});
		const { steamId } = user;
		expect(await FlairUnlockModel.countDocuments({ steamId })).toBe(0);
	});
});

describe("the way out", () => {
	test("signed out: 401 everywhere", async () => {
		expect((await call("GET", "/coloured-gems")).status).toBe(401);
		for (const path of ["/coloured-gems/change", "/coloured-gems/spend"]) {
			// biome-ignore lint/performance/noAwaitInLoops: two probes
			expect((await call("POST", path, { body: {} })).status).toBe(401);
		}
	});

	test("no route turns them into another currency or gives them away", async () => {
		const start = Object.fromEntries(
			COLOURED_GEM_CURRENCIES.map((currency) => [currency, 500])
		);
		const user = await makePlayer(start);
		for (const path of ["convert", "exchange", "gift", "sell", "withdraw"]) {
			// biome-ignore lint/performance/noAwaitInLoops: a few probes
			const res = await call("POST", `/coloured-gems/${path}`, {
				body: { amount: 3, currency: "gems", from: "red", to: "gems" },
				user,
			});
			expect(res.status).toBe(404);
		}
		expect(await profileOf(user)).toMatchObject({ ...NORMAL, ...start });
	});
});
