// Titan's own auctions for staff (#244) over HTTP: admins only, unknown while
// their own flag is off, put up from one cent, planned for players, cancelled
// with the bid going back, and a request sent twice puts up one auction.
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { randomUUID } from "node:crypto";
import { DAY_MS, HOUR_MS } from "@hype/contracts/auction-rules";
import type {
	Auction,
	AuctionList,
	CreateHouseAuctionBody,
	StaffAuction,
	StaffAuctionList,
} from "@hype/contracts/auctions";
import {
	MarketAuctionModel,
	mongoose,
	ProfileModel,
	ServerLogModel,
} from "@hype/db";

import { setFlag } from "../../services/core/flags";
import { makeItem } from "../../services/market/market.fixtures";
import { clearTestDatabase, resetTestDatabase } from "../../testing/db";
import {
	type SessionUser,
	sessionUserFactory,
} from "../../testing/session-users";
import { loadTestApp } from "../../testing/test-app";
import { createTestClient, errorCode } from "../../testing/test-client";

const { app, authEnv } = await loadTestApp();
const call = createTestClient(app, { origin: authEnv.origin });
const makeUser = sessionUserFactory(authEnv, {
	steamIdBase: 76_561_198_244_000_000n,
});

const switchAuctions = (on: boolean) =>
	setFlag("houseAuctions", on, new mongoose.Types.ObjectId());

let admin: SessionUser;

beforeAll(async () => {
	await resetTestDatabase();
	await Promise.all(
		Object.values(mongoose.models).map((m) => m.createCollection())
	);
	await Promise.all(Object.values(mongoose.models).map((m) => m.syncIndexes()));
	await switchAuctions(true);
	admin = await makeUser("admin");
}, 60_000);

afterAll(async () => {
	await clearTestDatabase();
	await mongoose.disconnect();
}, 60_000);

const inFuture = (ms: number) => new Date(Date.now() + ms).toISOString();

/** A hat from $0.01 that starts in a day and runs for a day. */
async function body(
	extra: Partial<CreateHouseAuctionBody> = {}
): Promise<CreateHouseAuctionBody> {
	const item = await makeItem(1000, "Titan Hat");
	return {
		endsAt: inFuture(2 * DAY_MS),
		itemId: String(item._id),
		startPrice: "0.01",
		startsAt: inFuture(DAY_MS),
		...extra,
	};
}

async function putUp(
	extra: Partial<CreateHouseAuctionBody> = {}
): Promise<StaffAuction> {
	const res = await call("POST", "/api/admin/auctions", {
		body: await body(extra),
		user: admin,
	});
	expect(res.status).toBe(201);
	return (await res.json()) as StaffAuction;
}

describe("who may", () => {
	test("guests, players and moderators may not", async () => {
		const { id } = await putUp();
		const before = await MarketAuctionModel.countDocuments();
		const [player, mod] = await Promise.all([
			makeUser("user"),
			makeUser("mod"),
		]);
		const answers = await Promise.all(
			[undefined, player, mod].map(async (user) => {
				const all = await Promise.all([
					call("GET", "/api/admin/auctions", { user }),
					call("POST", "/api/admin/auctions", { body: await body(), user }),
					call("POST", `/api/admin/auctions/${id}/cancel`, { user }),
				]);
				return all.map((res) => res.status);
			})
		);
		expect(answers).toEqual([
			[401, 401, 401],
			[403, 403, 403],
			[403, 403, 403],
		]);
		expect(await MarketAuctionModel.countDocuments()).toBe(before);
		const kept = await MarketAuctionModel.findById(id).lean();
		expect(kept?.status).toBe("active");
	});

	test("with the flag off every route is unknown", async () => {
		const { id } = await putUp();
		await switchAuctions(false);
		try {
			const answers = await Promise.all([
				call("GET", "/api/admin/auctions", { user: admin }),
				call("POST", "/api/admin/auctions", {
					body: await body(),
					user: admin,
				}),
				call("POST", `/api/admin/auctions/${id}/cancel`, { user: admin }),
			]);
			expect(answers.map((res) => res.status)).toEqual([404, 404, 404]);
		} finally {
			await switchAuctions(true);
		}
	});
});

describe("Titan auctions over HTTP", () => {
	test("a planned one is shown to players and takes no bid yet", async () => {
		const auction = await putUp();
		expect(auction).toMatchObject({
			bidCount: 0,
			cap: null,
			createdBy: { userId: admin.id },
			seller: null,
			startPrice: 1,
			status: "active",
			winner: null,
		});
		const player = await makeUser("user", { profile: { credits: 1000 } });
		const list = (await (
			await call("GET", "/api/market/auctions", { user: player })
		).json()) as AuctionList;
		const shown = list.auctions.find((a) => a.id === auction.id);
		expect(shown).toMatchObject({
			seller: null,
			startedAt: auction.startedAt,
			viewer: { isSeller: false, leading: false, myBid: null },
		});
		expect(shown).not.toHaveProperty("createdBy");
		const early = await call(
			"POST",
			`/api/market/auctions/${auction.id}/bids`,
			{
				body: { amount: "1" },
				user: player,
			}
		);
		expect(early.status).toBe(409);
		expect(await errorCode(early)).toBe("NOT_STARTED");
	});

	test("without a start it runs at once and takes a bid of one cent, which a cancel returns", async () => {
		const { id } = await putUp({ endsAt: inFuture(HOUR_MS), startsAt: null });
		const player = await makeUser("user", { profile: { credits: 1000 } });
		const res = await call("POST", `/api/market/auctions/${id}/bids`, {
			body: { amount: "0.01" },
			user: player,
		});
		expect(res.status).toBe(200);
		expect((await res.json()) as Auction).toMatchObject({
			currentBid: 1,
			viewer: { leading: true, myBid: 1 },
		});
		const cancel = await call("POST", `/api/admin/auctions/${id}/cancel`, {
			user: admin,
		});
		expect(cancel.status).toBe(200);
		expect((await cancel.json()) as StaffAuction).toMatchObject({
			status: "cancelled",
		});
		const profile = await ProfileModel.findOne({
			userId: player.id,
		}).lean();
		expect(profile?.credits).toBe(1000);
	});

	test("cancel and list", async () => {
		const { id } = await putUp();
		const res = await call("POST", `/api/admin/auctions/${id}/cancel`, {
			user: admin,
		});
		expect(res.status).toBe(200);
		expect((await res.json()) as StaffAuction).toMatchObject({
			id,
			status: "cancelled",
		});
		const list = (await (
			await call("GET", "/api/admin/auctions", { user: admin })
		).json()) as StaffAuctionList;
		expect(list.auctions.find((a) => a.id === id)?.status).toBe("cancelled");
		expect(
			await ServerLogModel.countDocuments({ target: `auction:${id}` })
		).toBe(2);
	});

	test("bad times, prices and items are refused", async () => {
		const cases: [Partial<CreateHouseAuctionBody>, number, string][] = [
			[{ endsAt: inFuture(DAY_MS) }, 400, "INVALID_TIMES"],
			[{ startsAt: inFuture(-DAY_MS) }, 400, "INVALID_TIMES"],
			[{ startPrice: "0" }, 400, "PRICE_TOO_LOW"],
			[
				{ itemId: String(new mongoose.Types.ObjectId()) },
				404,
				"ITEM_NOT_FOUND",
			],
		];
		const before = await MarketAuctionModel.countDocuments();
		for (const [change, status, code] of cases) {
			// biome-ignore lint/performance/noAwaitInLoops: one refusal at a time
			const res = await call("POST", "/api/admin/auctions", {
				body: await body(change),
				user: admin,
			});
			expect(res.status).toBe(status);
			expect(await errorCode(res)).toBe(code);
		}
		const noTime = await call("POST", "/api/admin/auctions", {
			body: { ...(await body()), endsAt: "tomorrow" },
			user: admin,
		});
		expect(noTime.status).toBe(400);
		expect(await MarketAuctionModel.countDocuments()).toBe(before);
	});

	test("the same request twice puts up one auction", async () => {
		const before = await MarketAuctionModel.countDocuments();
		const request = { body: await body(), key: randomUUID(), user: admin };
		const first = await call("POST", "/api/admin/auctions", request);
		const again = await call("POST", "/api/admin/auctions", request);
		expect([first.status, again.status]).toEqual([201, 201]);
		expect(await MarketAuctionModel.countDocuments()).toBe(before + 1);
	});
});
