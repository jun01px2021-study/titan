// Moving a player to another Steam account (#246). Mounted at /api/admin by
// ../admin.ts; the rules are in services/admin/account-moves.
//
//   GET  /users/:id/move/preview?to=<SteamID64>  root  what would move and what is in the way
//   POST /users/:id/move { toSteamId, confirm, reason, removeSignIns? }  root  make the move; a repeat answers with the first one
//   POST /users/:id/move/resume                  root  goes on with a move whose background part gave up
import {
	accountMoveInputSchema,
	accountMovePreviewQuerySchema,
	accountMovePreviewSchema,
	accountMoveResultSchema,
} from "@hype/contracts/account-moves";
import { Hono } from "hono";

import { type AppEnv, rateLimit, requireRole, validate } from "../../lib/http";
import { idempotent } from "../../lib/idempotency";
import { describe } from "../../lib/route-meta";
import {
	moveAccount,
	previewMove,
	resumeMove,
} from "../../services/admin/account-moves/move";
import { actorOf, assertCanModerate, idParam, loadTarget } from "./shared";

export const accountMoveRoutes = new Hono<AppEnv>()
	.get(
		"/users/:id/move/preview",
		describe({
			response: accountMovePreviewSchema,
			summary: "Preview a move to another Steam account",
		}),
		requireRole("root"),
		rateLimit({ key: "admin.move.preview", max: 20, windowMs: 60_000 }),
		validate("param", idParam),
		validate("query", accountMovePreviewQuerySchema),
		async (c) => {
			const { id } = c.req.valid("param");
			assertCanModerate(c, await loadTarget(id));
			return c.json(await previewMove(id, c.req.valid("query").to));
		}
	)
	.post(
		"/users/:id/move",
		describe({
			response: accountMoveResultSchema,
			summary: "Move a player to another Steam account and lock the old one",
		}),
		requireRole("root"),
		rateLimit({ key: "admin.move", max: 10, windowMs: 60_000 }),
		idempotent(),
		validate("param", idParam),
		validate("json", accountMoveInputSchema),
		async (c) => {
			const { id } = c.req.valid("param");
			const { reason, removeSignIns, toSteamId } = c.req.valid("json");
			assertCanModerate(c, await loadTarget(id));
			const result = await moveAccount({
				actor: actorOf(c),
				reason,
				removeSignIns,
				toSteamId,
				userId: id,
			});
			return c.json(result);
		}
	)
	.post(
		"/users/:id/move/resume",
		describe({
			response: accountMoveResultSchema,
			summary: "Go on with a move that stopped",
		}),
		requireRole("root"),
		rateLimit({ key: "admin.move", max: 10, windowMs: 60_000 }),
		idempotent(),
		validate("param", idParam),
		async (c) => {
			const { id } = c.req.valid("param");
			assertCanModerate(c, await loadTarget(id));
			return c.json(await resumeMove(actorOf(c), id));
		}
	);
