// Game domain router: the weapon lists staff change on titan.tf (balance
// domain, titantf/titan#1706; contract packages/game-contract/src/domains/balance.ts).
// Mounted by ../index.ts at /api/game/v1 behind the Bearer server-token
// middleware.
//
//   GET  /balance/:list?over=    the list as it is now (ETag/304)
//   POST /balance/:list/loaded   the version the calling server put in use
import {
	BalanceListParam,
	BalanceListQuery,
	BalanceListResponse,
	BalanceLoadedBody,
	BalanceLoadedResponse,
} from "@hype/game-contract";
import { Hono } from "hono";

import { validate } from "../../../lib/http";
import { describe } from "../../../lib/route-meta";
import { gameBalance, recordBalanceLoad } from "../../../services/balance/game";
import { type GameEnv, gameServer, perServerLimit } from "../auth";
import { jsonWithEtag } from "../etag";

export const balanceGameRoutes = new Hono<GameEnv>()
	.get(
		"/balance/:list",
		describe({
			response: BalanceListResponse,
			summary: "A weapon list with the changes made on titan.tf (ETag/304)",
			tags: ["game"],
		}),
		perServerLimit("game.balance.read", 60),
		validate("param", BalanceListParam),
		validate("query", BalanceListQuery),
		async (c) =>
			jsonWithEtag(
				c,
				BalanceListResponse.parse(
					await gameBalance(
						gameServer(c)._id,
						c.req.valid("param").list,
						c.req.valid("query").over
					)
				)
			)
	)
	.post(
		"/balance/:list/loaded",
		describe({
			response: BalanceLoadedResponse,
			summary: "Report the version of a weapon list the calling server uses",
			tags: ["game"],
		}),
		perServerLimit("game.balance.loaded", 60),
		validate("param", BalanceListParam),
		validate("json", BalanceLoadedBody),
		async (c) => {
			const { list } = c.req.valid("param");
			const { version } = c.req.valid("json");
			await recordBalanceLoad(gameServer(c)._id, list, version);
			return c.json(BalanceLoadedResponse.parse({ ok: true }));
		}
	);
