// /api/market/auctions over HTTP (#535): hidden while the flag is off, only
// signed-in players write, and a request sent twice runs once.
import { beforeAll, describe, expect, test } from "bun:test";
import { randomUUID } from "node:crypto";
import { HOUR_MS } from "@hype/contracts/auction-rules";
import type {
	Auction,
	AuctionDetail,
	AuctionList,
} from "@hype/contracts/auctions";
import { LedgerEntryModel, mongoose } from "@hype/db";

import { setFlag } from "../../services/core/flags";
import { createHouseAuction } from "../../services/market/house-auctions";
import { giveItem } from "../../services/market/market.fixtures";
import type { SessionUser } from "../../testing/session-users";
import { errorCode } from "../../testing/test-client";
import {
	credits,
	loadMarketRoutesSuite,
	makeRouteItem,
	ownerOf,
} from "./market-routes.fixtures";

const { call, makeUser } = await loadMarketRoutesSuite();

const switchAuctions = (on: boolean) =>
	setFlag("auctions", on, new mongoose.Types.ObjectId());

const switchHouseAuctions = (on: boolean) =>
	setFlag("houseAuctions", on, new mongoose.Types.ObjectId());

beforeAll(async () => {
	await switchAuctions(true);
});

async function start(seller: SessionUser, extra: Record<string, unknown> = {}) {
	const item = await makeRouteItem();
	const row = await giveItem(ownerOf(seller), item._id);
	return await call("POST", "/auctions", {
		body: {
			durationMs: 24 * HOUR_MS,
			inventoryItemId: String(row._id),
			startPrice: "1.00",
			...extra,
		},
		user: seller,
	});
}

async function started(seller: SessionUser) {
	const res = await start(seller);
	expect(res.status).toBe(201);
	return (await res.json()) as Auction;
}

/** An auction of Titan itself that runs now, from $0.01. */
async function houseAuctionId(): Promise<string> {
	const staff = await makeUser();
	const item = await makeRouteItem();
	const auction = await createHouseAuction(
		{ id: staff.id, name: "Staff", steamId: staff.steamId },
		{
			endsAt: new Date(Date.now() + 24 * HOUR_MS),
			itemId: item._id,
			startPrice: 1,
			startsAt: null,
		}
	);
	return String(auction._id);
}

/** Read, bid on and look for one auction: the two statuses, and is it listed. */
async function reach(id: string) {
	const buyer = await makeUser({ credits: 1000 });
	const page = await call("GET", `/auctions/${id}`);
	const bid = await call("POST", `/auctions/${id}/bids`, {
		body: { amount: "2" },
		user: buyer,
	});
	const list = (await (await call("GET", "/auctions")).json()) as AuctionList;
	return {
		bid: bid.status,
		listed: list.auctions.some((a) => a.id === id),
		page: page.status,
		paid: 1000 - (await credits(buyer)),
	};
}

const OPEN = { bid: 200, listed: true, page: 200, paid: 200 };
const HIDDEN = { bid: 404, listed: false, page: 404, paid: 0 };

describe("the flag", () => {
	test("off: every route is unknown", async () => {
		const seller = await makeUser();
		const { id } = await started(seller);
		await switchAuctions(false);
		try {
			const answers = await Promise.all([
				call("GET", "/auctions"),
				call("GET", `/auctions/${id}`),
				call("POST", `/auctions/${id}/cancel`, { user: seller }),
				call("POST", `/auctions/${id}/bids`, {
					body: { amount: "2" },
					user: seller,
				}),
				start(seller),
			]);
			expect(answers.map((r) => r.status)).toEqual(new Array(5).fill(404));
		} finally {
			await switchAuctions(true);
		}
	});

	test("Titan's auctions have a flag of their own", async () => {
		const seller = await makeUser();
		const { id: player } = await started(seller);
		const house = await houseAuctionId();
		expect(await reach(house)).toEqual(HIDDEN);
		expect(await reach(player)).toEqual(OPEN);
		await switchAuctions(false);
		await switchHouseAuctions(true);
		try {
			expect(await reach(house)).toEqual(OPEN);
			expect(await reach(player)).toEqual(HIDDEN);
			// Players still cannot put anything up.
			expect((await start(seller)).status).toBe(404);
		} finally {
			await switchHouseAuctions(false);
			await switchAuctions(true);
		}
	});
});

describe("auctions over HTTP", () => {
	test("start, bid, read and cancel", async () => {
		const seller = await makeUser();
		const buyer = await makeUser({ credits: 1000 });
		const auction = await started(seller);
		expect(auction).toMatchObject({
			cap: 2000,
			startPrice: 100,
			viewer: { isSeller: true, leading: false, myBid: null },
		});
		const bid = await call("POST", `/auctions/${auction.id}/bids`, {
			body: { amount: "2.50" },
			user: buyer,
		});
		expect(bid.status).toBe(200);
		expect(await credits(buyer)).toBe(750);
		const page = (await (
			await call("GET", `/auctions/${auction.id}`, { user: buyer })
		).json()) as AuctionDetail;
		expect(page).toMatchObject({
			bids: [{ amount: 250, bidder: 1, mine: true }],
			currentBid: 250,
			viewer: { leading: true, myBid: 250 },
		});
		const list = (await (await call("GET", "/auctions")).json()) as AuctionList;
		expect(list.auctions.map((a) => a.id)).toContain(auction.id);
		const cancel = await call("POST", `/auctions/${auction.id}/cancel`, {
			user: seller,
		});
		expect(await errorCode(cancel)).toBe("HAS_BIDS");
		const other = await started(seller);
		const gone = await call("POST", `/auctions/${other.id}/cancel`, {
			user: seller,
		});
		expect((await gone.json()) as Auction).toMatchObject({
			status: "cancelled",
		});
	});

	test("the same bid request twice takes the credits once", async () => {
		const buyer = await makeUser({ credits: 1000 });
		const { id } = await started(await makeUser());
		const request = { body: { amount: "3" }, key: randomUUID(), user: buyer };
		const first = await call("POST", `/auctions/${id}/bids`, request);
		const again = await call("POST", `/auctions/${id}/bids`, request);
		expect([first.status, again.status]).toEqual([200, 200]);
		expect(again.headers.get("idempotent-replayed")).toBe("true");
		expect(await credits(buyer)).toBe(700);
		expect(
			await LedgerEntryModel.countDocuments({
				reason: "market.auction.bid",
				userId: buyer.id,
			})
		).toBe(1);
	});

	test("guests read but do not write; bad input is refused", async () => {
		const seller = await makeUser();
		const { id } = await started(seller);
		expect((await call("GET", `/auctions/${id}`)).status).toBe(200);
		const guest = await call("POST", `/auctions/${id}/bids`, {
			body: { amount: "2" },
		});
		expect(guest.status).toBe(401);
		const buyer = await makeUser({ credits: 1000 });
		const odd = await call("POST", `/auctions/${id}/bids`, {
			body: { amount: "1e2" },
			user: buyer,
		});
		expect(await errorCode(odd)).toBe("INVALID_AMOUNT");
		const short = await start(seller, { durationMs: HOUR_MS });
		expect(await errorCode(short)).toBe("INVALID_DURATION");
		const buyout = await start(seller, { buyout: "15" });
		expect((await buyout.json()) as Auction).toMatchObject({ buyout: 1500 });
	});
});
