// The Old Pond (`/arcade/fishing`), behind the `fishing` flag. Mounted at
// /api/fishing by ./index.ts. The page says when the player struck and what
// they pressed while reeling; what bites, when, and how heavy it is stays in
// services/fishing until its time has come.
//
//   GET  /                       user  the player's basket, book and line
//   GET  /board                  user  the heaviest catches of the week
//   POST /cast { calm, cut }     user  put the line in the water
//   GET  /bite?line=             user  answers when the float goes under
//   POST /strike { line }        user  strike; the server's clock judges it
//   POST /reel { line, toggles } user  end the fight; replayed on the server
//   POST /sell { ids? }          user  catches for credits and XP
//   POST /release { ids? }       user  throw catches back
import {
	fishingBasketSchema,
	fishingBiteResultSchema,
	fishingBoardSchema,
	fishingCastResultSchema,
	fishingCastSchema,
	fishingLineSchema,
	fishingReelResultSchema,
	fishingReelSchema,
	fishingReleaseResultSchema,
	fishingSellResultSchema,
	fishingStateSchema,
	fishingStrikeResultSchema,
} from "@hype/contracts/fishing";
import { Hono } from "hono";

import { requireFlag } from "../lib/flags";
import {
	type AppEnv,
	currentUser,
	rateLimit,
	requireUser,
	validate,
} from "../lib/http";
import { idempotent } from "../lib/idempotency";
import { describe } from "../lib/route-meta";
import { fishingErrorDocs } from "../services/fishing/errors";
import { fishingBoard } from "../services/fishing/leaderboard";
import { awaitBite, castLine, strikeLine } from "../services/fishing/line";
import { reelIn } from "../services/fishing/reel";
import { releaseCatches, sellCatches } from "../services/fishing/sell";
import { getPond } from "../services/fishing/store";

const TAGS = ["fishing"];
const MINUTE = 60_000;

/** A round takes ten seconds and more; early strikes and cut lines go faster. */
const castLimit = rateLimit({ key: "fishing.cast", max: 40, windowMs: MINUTE });
/** Every request here may stay open for the whole wait. */
const biteLimit = rateLimit({ key: "fishing.bite", max: 60, windowMs: MINUTE });
const lineLimit = rateLimit({ key: "fishing.line", max: 90, windowMs: MINUTE });
const sellLimit = rateLimit({ key: "fishing.sell", max: 30, windowMs: MINUTE });

export const fishingRoutes = new Hono<AppEnv>()
	.use("*", requireFlag("fishing"))
	.get(
		"/",
		describe({
			response: fishingStateSchema,
			summary: "Your pond: basket, catch book, line and the weekly cap",
			tags: TAGS,
		}),
		requireUser,
		async (c) => c.json(await getPond(currentUser(c).id))
	)
	.get(
		"/board",
		describe({
			response: fishingBoardSchema,
			summary: "The heaviest catches of this week",
			tags: TAGS,
		}),
		requireUser,
		async (c) => c.json(await fishingBoard(currentUser(c).id))
	)
	.post(
		"/cast",
		describe({
			errors: fishingErrorDocs("basketFull", "busy", "lineOut"),
			response: fishingCastResultSchema,
			summary: "Cast your line; one per player",
			tags: TAGS,
		}),
		requireUser,
		castLimit,
		idempotent(),
		validate("json", fishingCastSchema),
		async (c) => c.json(await castLine(currentUser(c).id, c.req.valid("json")))
	)
	.get(
		"/bite",
		describe({
			errors: fishingErrorDocs("noLine"),
			response: fishingBiteResultSchema,
			summary: "Long poll: answers when the float goes under",
			tags: TAGS,
		}),
		requireUser,
		biteLimit,
		validate("query", fishingLineSchema),
		async (c) =>
			c.json(
				await awaitBite(
					currentUser(c).id,
					c.req.valid("query").line,
					c.req.raw.signal
				)
			)
	)
	.post(
		"/strike",
		describe({
			errors: fishingErrorDocs("busy", "noLine"),
			response: fishingStrikeResultSchema,
			summary: "Strike once; early, late or hooked by the server's clock",
			tags: TAGS,
		}),
		requireUser,
		lineLimit,
		idempotent(),
		validate("json", fishingLineSchema),
		async (c) =>
			c.json(await strikeLine(currentUser(c).id, c.req.valid("json").line))
	)
	.post(
		"/reel",
		describe({
			errors: fishingErrorDocs("busy", "noLine", "reelRefused"),
			response: fishingReelResultSchema,
			summary: "End the fight; the server plays it again from your presses",
			tags: TAGS,
		}),
		requireUser,
		lineLimit,
		idempotent(),
		validate("json", fishingReelSchema),
		async (c) => c.json(await reelIn(currentUser(c).id, c.req.valid("json")))
	)
	.post(
		"/sell",
		describe({
			errors: fishingErrorDocs("busy", "empty", "weekFull"),
			response: fishingSellResultSchema,
			summary: "Sell catches for credits and XP, within the weekly cap",
			tags: TAGS,
		}),
		requireUser,
		sellLimit,
		idempotent(),
		validate("json", fishingBasketSchema),
		async (c) =>
			c.json(await sellCatches(currentUser(c).id, c.req.valid("json").ids))
	)
	.post(
		"/release",
		describe({
			errors: fishingErrorDocs("busy", "empty"),
			response: fishingReleaseResultSchema,
			summary: "Throw catches back into the pond",
			tags: TAGS,
		}),
		requireUser,
		sellLimit,
		idempotent(),
		validate("json", fishingBasketSchema),
		async (c) =>
			c.json(await releaseCatches(currentUser(c).id, c.req.valid("json").ids))
	);
