// The staff board (#497, services/admin/board): GitHub issues, reported forum
// threads, support records and Discord on one kanban board.
//
//   GET  /board        mod   the cards per column, filtered (short cache)
//   POST /board/move   mod   move a card; a GitHub issue needs admin, checked
//                            by the service
import {
	boardMoveInput,
	boardMoveResponse,
	boardQuery,
	boardResponse,
} from "@hype/contracts/staff-board";
import { Hono } from "hono";

import {
	type AppEnv,
	currentUser,
	rateLimit,
	requireRole,
	validate,
} from "../../lib/http";
import { idempotent } from "../../lib/idempotency";
import { describe } from "../../lib/route-meta";
import { getBoard } from "../../services/admin/board/board";
import { moveBoardCard } from "../../services/admin/board/move";
import { actorOf } from "../support/shared";

export const boardRoutes = new Hono<AppEnv>()
	.get(
		"/board",
		describe({
			response: boardResponse,
			summary: "The staff board: open work of every source, per column (mod)",
		}),
		requireRole("mod"),
		validate("query", boardQuery),
		async (c) =>
			c.json(
				await getBoard(currentUser(c).role ?? "user", c.req.valid("query"))
			)
	)
	.post(
		"/board/move",
		describe({
			errors: [
				{ code: "NOT_FOUND", status: 404 },
				{ code: "MOVE_NOT_ALLOWED", status: 409 },
				{ code: "GITHUB_FAILED", status: 502 },
				{ code: "GITHUB_OFF", status: 503 },
			],
			response: boardMoveResponse,
			summary: "Move a card on the staff board (mod; GitHub issues: admin)",
		}),
		requireRole("mod"),
		rateLimit({ key: "admin.board.move", max: 30, windowMs: 60_000 }),
		idempotent(),
		validate("json", boardMoveInput),
		async (c) => c.json(await moveBoardCard(actorOf(c), c.req.valid("json")))
	);
