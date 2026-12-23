// The loadouts I wear on Titan's servers (#1726), mounted before the loadout
// routes by ./index.ts, at /api/tf2/creations/loadouts:
//
//   GET    /active           user  my active loadout of each class that has one
//   PUT    /active           user  wear one of my own; it replaces its class's
//   DELETE /active/:class    user  wear my own Steam items on that class again
//
// Each answers the whole list, so the page needs no second read.

import {
	type ActiveLoadouts,
	activeLoadoutsSchema,
	useLoadoutSchema,
} from "@hype/contracts/tf2-creations/active";
import { tfClassSchema } from "@hype/contracts/tf2-creations/common";
import { Hono } from "hono";
import { z } from "zod";

import {
	type AppEnv,
	currentUser,
	rateLimit,
	requireUser,
	validate,
} from "../../lib/http";
import { idempotent } from "../../lib/idempotency";
import { describe } from "../../lib/route-meta";
import { isFlagEnabled } from "../../services/core/flags";
import {
	activeLoadouts,
	clearLoadout,
	wearLoadout,
} from "../../services/tf2/creations/active";
import type { CreationService } from "../../services/tf2/creations/service";
import { assertNotBanned } from "../chat/context";
import { creationRateLimits } from "./limits";

const tags = ["tf2-creations"];

async function answer(userId: string): Promise<ActiveLoadouts> {
	const [active, enabled] = await Promise.all([
		activeLoadouts(userId),
		isFlagEnabled("wearLoadouts"),
	]);
	return { active, enabled };
}

export function activeLoadoutRoutes(service: () => CreationService) {
	const limits = creationRateLimits("loadout");
	const writeLimit = rateLimit(limits.write);

	return new Hono<AppEnv>()
		.get(
			"/active",
			describe({
				response: activeLoadoutsSchema,
				summary: "The loadouts I wear on Titan's servers, one per class",
				tags,
			}),
			requireUser,
			rateLimit(limits.read),
			async (c) => c.json(await answer(currentUser(c).id))
		)
		.put(
			"/active",
			describe({
				errors: [
					{ code: "NOT_FOUND", status: 404 },
					{ code: "FORBIDDEN", status: 403 },
				],
				response: activeLoadoutsSchema,
				summary: "Wear one of my loadouts on Titan's servers",
				tags,
			}),
			requireUser,
			writeLimit,
			idempotent({ required: false }),
			validate("json", useLoadoutSchema),
			async (c) => {
				assertNotBanned(c);
				const userId = currentUser(c).id;
				const { slug } = c.req.valid("json");
				await wearLoadout(await service().loadOwned(slug, userId));
				return c.json(await answer(userId));
			}
		)
		.delete(
			"/active/:class",
			describe({
				response: activeLoadoutsSchema,
				summary: "Wear my own Steam items on this class again",
				tags,
			}),
			requireUser,
			writeLimit,
			idempotent({ required: false }),
			validate("param", z.object({ class: tfClassSchema })),
			async (c) => {
				const userId = currentUser(c).id;
				await clearLoadout(userId, c.req.valid("param").class);
				return c.json(await answer(userId));
			}
		);
}
