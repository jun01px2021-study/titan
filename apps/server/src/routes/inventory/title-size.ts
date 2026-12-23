// The Title Resizer (#1676): change the size of one of your titles with a
// Title Resizer you own, or set it back to the normal size. The service
// decides everything (ownership, a title, the tool, the limits); both routes
// answer with the copy as it is now, like Paint Cans (./paint.ts).
import { itemDefSchema } from "@hype/contracts/inventory-schemas";
import { Hono } from "hono";
import { z } from "zod";

import { type AppEnv, objectId, requireUser, validate } from "../../lib/http";
import { idempotent } from "../../lib/idempotency";
import { describe } from "../../lib/route-meta";
import {
	resetTitleSize,
	resizeTitle,
} from "../../services/inventory/title-size";
import { idParam, itemActionLimit, me } from "./shared";
import { toolAnswer } from "./tool-answer";

const resultView = z.object({
	item: itemDefSchema.extend({
		count: z.number(),
		favourite: z.boolean(),
		id: z.string(),
		titleSize: z.object({ at: z.string(), percent: z.number() }).nullable(),
	}),
	message: z.string(),
});

/** The limits and steps are checked by the service, which words them. */
const sizeBody = z.object({
	percent: z.number(),
	toolId: objectId,
});

const ERRORS = [
	{ code: "ITEM_NOT_FOUND", status: 404 },
	{ code: "NOT_RESIZABLE", status: 409 },
	{ code: "ITEM_WRAPPED", status: 409 },
	{ code: "ITEM_GONE", status: 409 },
];

export const titleSizeRoutes = new Hono<AppEnv>()
	.post(
		"/items/:id/title-size",
		describe({
			description:
				"Spends one of your Title Resizers on one of your titles: it shows at `percent` of the normal size above your head in game and in its previews. `percent` goes from 75 to 150 in steps of 5; 100 is the normal size, which the DELETE gives back for free. Resizing a resized title replaces its size.",
			errors: [
				...ERRORS,
				{ code: "NOT_A_TITLE_RESIZER", status: 400 },
				{ code: "INVALID_TITLE_SIZE", status: 400 },
			],
			response: resultView,
			summary: "Resize a title with a Title Resizer",
			tags: ["inventory"],
		}),
		requireUser,
		itemActionLimit,
		idempotent(),
		validate("param", idParam),
		validate("json", sizeBody),
		async (c) => {
			const { percent, toolId } = c.req.valid("json");
			const itemId = c.req.valid("param").id;
			const done = await resizeTitle({ ...me(c), itemId, toolId }, percent);
			return c.json(await toolAnswer(c, done));
		}
	)
	.delete(
		"/items/:id/title-size",
		describe({
			description:
				"Sets one of your resized titles back to its normal size. The Title Resizer is not given back.",
			errors: [...ERRORS, { code: "NOT_RESIZED", status: 409 }],
			response: resultView,
			summary: "Set a title back to its normal size",
			tags: ["inventory"],
		}),
		requireUser,
		itemActionLimit,
		idempotent(),
		validate("param", idParam),
		async (c) => {
			const done = await resetTitleSize({
				...me(c),
				itemId: c.req.valid("param").id,
			});
			return c.json(await toolAnswer(c, done));
		}
	);
