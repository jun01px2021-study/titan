// Paint Cans (#1357): paint one of your name tags or titles with a Paint Can
// you own, or take its paint off. The service decides everything (ownership,
// paintable item, the can, the custom colour); both routes answer with the
// copy as it is now.
import { itemDefSchema } from "@hype/contracts/inventory-schemas";
import { type Context, Hono } from "hono";
import { z } from "zod";

import {
	type AppEnv,
	notFound,
	objectId,
	requireUser,
	validate,
} from "../../lib/http";
import { idempotent } from "../../lib/idempotency";
import { describe } from "../../lib/route-meta";
import {
	applyPaint,
	type PaintResult,
	removePaint,
} from "../../services/inventory/paint";
import { inspectItem } from "../../services/inventory/queries";
import { refreshGameTitles } from "../../services/titles/game-tag";
import { idParam, itemActionLimit, me } from "./shared";

const paintView = z.object({
	at: z.string(),
	key: z.string(),
	spec: z.string(),
});

const resultView = z.object({
	item: itemDefSchema.extend({
		count: z.number(),
		favourite: z.boolean(),
		id: z.string(),
		paint: paintView.nullable(),
	}),
	message: z.string(),
});

/** A Custom Paint Can's colour: "RRGGBB" or a gradient spec, checked by the service. */
const paintBody = z.object({
	canId: objectId,
	spec: z.string().max(200).optional(),
});

const ERRORS = [
	{ code: "ITEM_NOT_FOUND", status: 404 },
	{ code: "NOT_PAINTABLE", status: 409 },
	{ code: "ITEM_WRAPPED", status: 409 },
	{ code: "ITEM_GONE", status: 409 },
];

/**
 * The copy as the inventory shows it (`PaintItemResult`, @hype/contracts
 * inventory); a painted title's game tag is re-sent.
 */
async function answer(c: Context<AppEnv>, done: PaintResult) {
	const owner = me(c);
	if (done.title) {
		await refreshGameTitles([owner.steamId]);
	}
	const user = c.get("user");
	const shown = await inspectItem(
		done.itemId,
		user ? { id: user.id, role: user.role } : null
	);
	if (!shown) {
		throw notFound();
	}
	return { item: shown.item, message: done.message };
}

export const paintRoutes = new Hono<AppEnv>()
	.post(
		"/items/:id/paint",
		describe({
			description:
				"Spends one of your Paint Cans on one of your name tags or titles: the item shows the can's colour everywhere (chat, profile, item cards, in game) and reads Paint Color: <name>. Painting a painted item replaces its colour. The Custom Paint Can needs `spec`: RRGGBB, or a gradient `<sweep|pulse> <seconds> <RRGGBB> <RRGGBB>...` of 2 to 8 colours.",
			errors: [
				...ERRORS,
				{ code: "NOT_A_PAINT_CAN", status: 400 },
				{ code: "INVALID_PAINT", status: 400 },
			],
			response: resultView,
			summary: "Paint a name tag or title with a Paint Can",
			tags: ["inventory"],
		}),
		requireUser,
		itemActionLimit,
		idempotent(),
		validate("param", idParam),
		validate("json", paintBody),
		async (c) => {
			const { canId, spec } = c.req.valid("json");
			const done = await applyPaint({
				...me(c),
				canId,
				itemId: c.req.valid("param").id,
				spec: spec ?? null,
			});
			return c.json(await answer(c, done));
		}
	)
	.delete(
		"/items/:id/paint",
		describe({
			description:
				"Takes the paint off one of your name tags or titles: it shows its own colour again. The Paint Can is not given back.",
			errors: [...ERRORS, { code: "NOT_PAINTED", status: 409 }],
			response: resultView,
			summary: "Remove the paint from a name tag or title",
			tags: ["inventory"],
		}),
		requireUser,
		itemActionLimit,
		idempotent(),
		validate("param", idParam),
		async (c) => {
			const done = await removePaint({
				...me(c),
				itemId: c.req.valid("param").id,
			});
			return c.json(await answer(c, done));
		}
	);
