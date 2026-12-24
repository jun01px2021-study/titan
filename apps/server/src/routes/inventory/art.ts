// The art jigsaws of the signed-in player (#301).
import {
	artFinishRequestSchema,
	artFinishSchema,
	artStateSchema,
} from "@hype/contracts/art-schemas";
import { Hono } from "hono";
import { z } from "zod";

import {
	type AppEnv,
	currentProfile,
	requireUser,
	validate,
} from "../../lib/http";
import { idempotent } from "../../lib/idempotency";
import { describe } from "../../lib/route-meta";
import { artState, finishArtwork } from "../../services/inventory/art-progress";
import { itemActionLimit, me } from "./shared";

export const artRoutes = new Hono<AppEnv>()
	.get(
		"/art",
		describe({
			description:
				"Every artwork with the player's copies of its nine pieces and how many times they finished it. The names, pictures and credits are in `@hype/contracts/art-pieces`.",
			response: artStateSchema,
			summary: "Your art pieces",
		}),
		requireUser,
		async (c) => c.json(await artState(currentProfile(c).userId))
	)

	.post(
		"/art/:artwork/finish",
		describe({
			description:
				"Takes one free copy of each of the nine pieces and gives the finished artwork, an Iconic item, in one transaction. The first time for each artwork also pays XP. `finished` is how many times the player had finished it before this press: when an earlier press already did it, nothing is taken and `repeated` is true.",
			errors: [
				{
					code: "ARTWORK_NOT_FOUND",
					description: "No such artwork",
					status: 404,
				},
				{
					code: "ART_PIECES_MISSING",
					description: "No free copy of one of the pieces",
					status: 409,
				},
			],
			response: artFinishSchema,
			summary: "Finish an artwork",
		}),
		requireUser,
		itemActionLimit,
		idempotent(),
		validate("param", z.object({ artwork: z.string().max(60) })),
		validate("json", artFinishRequestSchema),
		async (c) =>
			c.json(
				await finishArtwork(
					me(c),
					c.req.valid("param").artwork,
					c.req.valid("json").finished
				)
			)
	);
