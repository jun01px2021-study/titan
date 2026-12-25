// Titan's own auctions on the Marketplace (#244) for staff. Mounted at
// /api/admin by ../admin.ts; players see and bid on them at
// /api/market/auctions. Behind the flag `houseAuctions`, apart from
// the auctions of players: while it is off every route here answers 404 and
// stays out of the API reference. Every change is in the staff log
// (services/market/house-auctions.ts).
//
//   GET  /auctions             admin  planned, running and ended ones
//   POST /auctions             admin  put one up: item, start, end, starting bid
//   POST /auctions/:id/cancel  admin  cancel one, the held bid goes back
import {
	createHouseAuctionSchema,
	type StaffAuction,
	type StaffAuctionList,
	staffAuctionListSchema,
	staffAuctionSchema,
} from "@hype/contracts/auctions";
import { Hono } from "hono";

import { requireFlag } from "../../lib/flags";
import { type AppEnv, rateLimit, requireRole, validate } from "../../lib/http";
import { idempotent } from "../../lib/idempotency";
import { describe } from "../../lib/route-meta";
import { parseDollars } from "../../services/market/common";
import {
	cancelHouseAuction,
	createHouseAuction,
	listHouseAuctions,
	staffAuctionView,
} from "../../services/market/house-auctions";
import { actorOf, idParam } from "./shared";

const writeLimit = rateLimit({
	key: "admin.auctions.write",
	max: 30,
	store: "memory",
	windowMs: 60_000,
});

export const auctionsAdminRoutes = new Hono<AppEnv>()
	.use("/auctions/*", requireFlag("houseAuctions"))
	.get(
		"/auctions",
		describe({
			response: staffAuctionListSchema,
			summary: "Titan's own auctions, the newest start first",
		}),
		requireRole("admin"),
		async (c) => {
			const body: StaffAuctionList = await listHouseAuctions(actorOf(c).id);
			return c.json(body);
		}
	)
	.post(
		"/auctions",
		describe({
			errors: [
				{ code: "INVALID_TIMES", status: 400 },
				{ code: "ITEM_NOT_FOUND", status: 404 },
				{ code: "MEDAL_LOCKED", status: 409 },
				{ code: "NOT_TRADABLE", status: 409 },
				{ code: "PRICE_TOO_HIGH", status: 400 },
				{ code: "PRICE_TOO_LOW", status: 400 },
			],
			response: staffAuctionSchema,
			status: 201,
			summary:
				"Put up an auction of Titan itself (starting bid in dollars); the item is made for the winner",
		}),
		requireRole("admin"),
		writeLimit,
		idempotent(),
		validate("json", createHouseAuctionSchema),
		async (c) => {
			const { endsAt, itemId, startPrice, startsAt } = c.req.valid("json");
			const actor = actorOf(c);
			const auction = await createHouseAuction(actor, {
				endsAt: new Date(endsAt),
				itemId,
				startPrice: parseDollars(startPrice),
				startsAt: startsAt === null ? null : new Date(startsAt),
			});
			const body: StaffAuction = await staffAuctionView(auction, actor.id);
			return c.json(body, 201);
		}
	)
	.post(
		"/auctions/:id/cancel",
		describe({
			errors: [
				{ code: "AUCTION_ENDED", status: 409 },
				{ code: "NOT_FOUND", status: 404 },
			],
			response: staffAuctionSchema,
			summary:
				"Cancel an auction of Titan itself; the highest bid goes back to the bidder",
		}),
		requireRole("admin"),
		writeLimit,
		idempotent(),
		validate("param", idParam),
		async (c) => {
			const actor = actorOf(c);
			const auction = await cancelHouseAuction(actor, c.req.valid("param").id);
			const body: StaffAuction = await staffAuctionView(auction, actor.id);
			return c.json(body);
		}
	);
