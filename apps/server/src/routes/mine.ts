// Australium Mine (`/arcade/mine`), behind the `mine` flag. Mounted at
// /api/mine by ./index.ts. The browser only says what the player pressed: the
// ore, the prices and the time are worked out in services/mine.
//
//   GET  /                          user  the player's mine
//   POST /dig { hits }              user  a bundle of hits on the rock
//   POST /helpers { helper, count, from }  user  buy the next levels of a helper
//   POST /smelt { bars, from }      user  ore for credits and XP
//   POST /blast { from }            user  open a full mine to a new vein
import {
	mineBlastResultSchema,
	mineBlastSchema,
	mineBuyResultSchema,
	mineBuySchema,
	mineDigResultSchema,
	mineDigSchema,
	mineSmeltResultSchema,
	mineSmeltSchema,
	mineStateSchema,
} from "@hype/contracts/mine";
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
import { mineErrorDocs } from "../services/mine/errors";
import { blastMine, buyHelper, digMine, getMine } from "../services/mine/mine";
import { smeltOre } from "../services/mine/smelt";

const TAGS = ["mine"];

/** The page sends a bundle every two seconds; this leaves room for more tabs. */
const digLimit = rateLimit({ key: "mine.dig", max: 120, windowMs: 60_000 });
const buyLimit = rateLimit({ key: "mine.buy", max: 90, windowMs: 60_000 });
const smeltLimit = rateLimit({ key: "mine.smelt", max: 20, windowMs: 60_000 });

export const mineRoutes = new Hono<AppEnv>()
	.use("*", requireFlag("mine"))
	.get(
		"/",
		describe({
			response: mineStateSchema,
			summary: "Your mine: ore, helpers, bars of the day and the weekly cap",
			tags: TAGS,
		}),
		requireUser,
		async (c) => c.json(await getMine(currentUser(c).id))
	)
	.post(
		"/dig",
		describe({
			errors: mineErrorDocs("busy"),
			response: mineDigResultSchema,
			summary: "Send hits on the rock; at most ten a second count",
			tags: TAGS,
		}),
		requireUser,
		digLimit,
		idempotent(),
		validate("json", mineDigSchema),
		async (c) =>
			c.json(await digMine(currentUser(c).id, c.req.valid("json").hits))
	)
	.post(
		"/helpers",
		describe({
			errors: mineErrorDocs("busy", "changed", "helperFull", "notEnoughOre"),
			response: mineBuyResultSchema,
			summary: "Buy the next levels of a helper with ore",
			tags: TAGS,
		}),
		requireUser,
		buyLimit,
		idempotent(),
		validate("json", mineBuySchema),
		async (c) => c.json(await buyHelper(currentUser(c).id, c.req.valid("json")))
	)
	.post(
		"/smelt",
		describe({
			errors: mineErrorDocs(
				"busy",
				"changed",
				"dayFull",
				"notEnoughOre",
				"weekFull"
			),
			response: mineSmeltResultSchema,
			summary: "Smelt ore into bars for credits and XP, within the weekly cap",
			tags: TAGS,
		}),
		requireUser,
		smeltLimit,
		idempotent(),
		validate("json", mineSmeltSchema),
		async (c) => c.json(await smeltOre(currentUser(c).id, c.req.valid("json")))
	)
	.post(
		"/blast",
		describe({
			errors: mineErrorDocs("busy", "changed", "lastVein", "notFull"),
			response: mineBlastResultSchema,
			summary: "Blast a full mine open for a vein that digs 10 % faster",
			tags: TAGS,
		}),
		requireUser,
		smeltLimit,
		idempotent(),
		validate("json", mineBlastSchema),
		async (c) =>
			c.json(await blastMine(currentUser(c).id, c.req.valid("json").from))
	);
