// Blueprints (#1658): items crafted out of other items. Mounted at
// /api/blueprints by ./index.ts.
//
//   GET  /             public     every recipe
//   GET  /me           signed in  what you can craft with and your last crafts
//   POST /:id/craft    signed in  craft one from the picked copies
import {
	blueprintsSchema,
	CRAFT_FEE_CHANGED,
	CRAFT_INPUTS_CHANGED,
	craftBodySchema,
	craftingStateSchema,
	craftResponseSchema,
} from "@hype/contracts/blueprints";
import { Hono } from "hono";
import { z } from "zod";

import {
	type AppEnv,
	currentProfile,
	rateLimit,
	requireUser,
	validate,
} from "../lib/http";
import { idempotent } from "../lib/idempotency";
import { describe } from "../lib/route-meta";
import { craftBlueprint, craftingState } from "../services/blueprints/craft";
import { listBlueprints } from "../services/blueprints/recipes";
import { me } from "./inventory/shared";

const tags = ["inventory"];
const blueprintParam = z.object({ id: z.string().min(1).max(64) });

export const blueprintRoutes = new Hono<AppEnv>()
	.get(
		"/",
		describe({
			response: blueprintsSchema,
			summary: "Every blueprint: what goes in and what comes out",
			tags,
		}),
		async (c) => c.json({ blueprints: await listBlueprints() })
	)
	.get(
		"/me",
		describe({
			description:
				"The copies that fit a blueprint, also the ones that are equipped, a favourite or in a trade (those can not go in), and your last crafts.",
			response: craftingStateSchema,
			summary: "What you can craft with, and your last crafts",
			tags,
		}),
		requireUser,
		async (c) => {
			const { name, userId } = currentProfile(c);
			return c.json(await craftingState({ name, userId: String(userId) }));
		}
	)
	.post(
		"/:id/craft",
		describe({
			description:
				"Crafts one blueprint. `inputs` has the inventory id of one of your copies for every slot, by slot key (`<input id>:<position>`, the first is 0). The copies are used up and the result is given in one step: when one of them was sold, equipped, made a favourite or put in a trade meanwhile, nothing changes. A trade-up (`trade-up-common` and up) rolls one item of the recipe's list and can cost credits: `fee` is what you agree to pay, the average shop price of a result minus the `worth` of the items. When it is more by then, nothing changes.",
			errors: [
				{ code: "BLUEPRINT_NOT_FOUND", status: 404 },
				{ code: CRAFT_FEE_CHANGED, status: 409 },
				{ code: CRAFT_INPUTS_CHANGED, status: 409 },
				{ code: "INSUFFICIENT_FUNDS", status: 400 },
			],
			response: craftResponseSchema,
			summary: "Craft a blueprint",
			tags,
		}),
		requireUser,
		rateLimit({ key: "blueprints.craft", max: 30, windowMs: 60_000 }),
		idempotent(),
		validate("param", blueprintParam),
		validate("json", craftBodySchema),
		async (c) =>
			c.json(
				await craftBlueprint(me(c), {
					blueprintId: c.req.valid("param").id,
					...c.req.valid("json"),
				})
			)
	);
