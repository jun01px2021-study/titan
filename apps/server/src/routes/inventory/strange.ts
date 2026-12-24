// Strange items (#1358, #316): make one of your items Strange, or move the kills
// of one copy to another. The service decides everything (ownership, the item,
// the tool, the count); both routes answer with the copy as it is now, like
// Paint Cans (./paint.ts).
import { itemDefSchema } from "@hype/contracts/inventory-schemas";
import { Hono } from "hono";
import { z } from "zod";

import { type AppEnv, objectId, requireUser, validate } from "../../lib/http";
import { idempotent } from "../../lib/idempotency";
import { describe } from "../../lib/route-meta";
import {
	makeStrange,
	moveStrangeKills,
} from "../../services/inventory/strange";
import { idParam, itemActionLimit, me } from "./shared";
import { toolAnswer } from "./tool-answer";

const resultView = z.object({
	item: itemDefSchema.extend({
		count: z.number(),
		favourite: z.boolean(),
		id: z.string(),
		strange: z.object({ kills: z.number().int() }).nullable(),
	}),
	message: z.string(),
});

const ERRORS = [
	{ code: "ITEM_NOT_FOUND", status: 404 },
	{ code: "NOT_A_STRANGE_TOOL", status: 400 },
	{ code: "NOT_STRANGEABLE", status: 409 },
	{ code: "ITEM_WRAPPED", status: 409 },
	{ code: "ITEM_GONE", status: 409 },
];

export const strangeRoutes = new Hono<AppEnv>()
	.post(
		"/items/:id/strange",
		describe({
			description:
				"Spends one of your Strangifiers to make one of your items Strange. A Strange item counts your kills on official servers while it is in your active loadout preset. Works on every item type with a loadout slot except consumables and weapons.",
			errors: [...ERRORS, { code: "ALREADY_STRANGE", status: 409 }],
			response: resultView,
			summary: "Make an item Strange",
			tags: ["inventory"],
		}),
		requireUser,
		itemActionLimit,
		idempotent(),
		validate("param", idParam),
		validate("json", z.object({ toolId: objectId })),
		async (c) => {
			const done = await makeStrange({
				...me(c),
				itemId: c.req.valid("param").id,
				toolId: c.req.valid("json").toolId,
			});
			return c.json(await toolAnswer(c, done));
		}
	)
	.post(
		"/items/:id/strange-count",
		describe({
			description:
				"Spends one of your Strange Count Transfer Tools to add all kills of the copy `fromId` to this copy of the same item. Both must be yours and Strange. The other copy goes back to 0 in the same transaction.",
			errors: [
				...ERRORS,
				{ code: "NOT_STRANGE", status: 409 },
				{ code: "NOT_THE_SAME_ITEM", status: 409 },
				{ code: "NO_KILLS_TO_MOVE", status: 409 },
			],
			response: resultView,
			summary: "Move a Strange count to another copy",
			tags: ["inventory"],
		}),
		requireUser,
		itemActionLimit,
		idempotent(),
		validate("param", idParam),
		validate("json", z.object({ fromId: objectId, toolId: objectId })),
		async (c) => {
			const { fromId, toolId } = c.req.valid("json");
			const itemId = c.req.valid("param").id;
			const done = await moveStrangeKills({ ...me(c), itemId, toolId }, fromId);
			return c.json(await toolAnswer(c, done));
		}
	);
