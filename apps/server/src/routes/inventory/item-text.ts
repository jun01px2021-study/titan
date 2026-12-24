// A player's own text of a blank text item (Hud Title, Join, Join Team and
// Leave Message, Death Card, Spectator and Dead Tag, Gravestone Message;
// @hype/contracts item-effects). The text is shown to other players in game, so
// the service checks ownership, that the item is blank and the shared text rules; the
// body is only a string.
import { Hono } from "hono";
import { z } from "zod";

import { type AppEnv, requireUser, validate } from "../../lib/http";
import { describe } from "../../lib/route-meta";
import {
	clearItemText,
	getItemText,
	setItemText,
} from "../../services/inventory";
import { giftWrapRoutes } from "./gift-wrap";
import { itemTagRoutes } from "./item-tags";
import { paintRoutes } from "./paint";
import { idParam, itemActionLimit, me } from "./shared";
import { strangeRoutes } from "./strange";
import { styleRoutes } from "./style";
import { titleSizeRoutes } from "./title-size";
import { upgradeRoutes } from "./upgrade";
import { weaponRepairRoutes } from "./weapon-repair";

const TEXT_ERRORS = [
	{ code: "ITEM_NOT_FOUND", status: 404 },
	{ code: "NOT_A_TEXT_ITEM", status: 400 },
	{ code: "NOT_BLANK", status: 400 },
];

const textView = z.object({
	editable: z.boolean(),
	function: z.string(),
	itemId: z.string(),
	needsPlus: z.boolean(),
	text: z.string().nullable(),
});

/** Generous transport cap; the type's own limit is checked by the service. */
const textBody = z.object({ text: z.string().max(400) });

export const itemTextRoutes = new Hono<AppEnv>()
	// Gift Wrap (#1351): /items/:id/wrap and /items/:id/unwrap.
	.route("/", giftWrapRoutes)
	// Paint Cans (#1357): POST and DELETE /items/:id/paint.
	.route("/", paintRoutes)
	// Item styles (#1678): PUT /items/:id/style.
	.route("/", styleRoutes)
	// Title Resizer (#1676): POST and DELETE /items/:id/title-size.
	.route("/", titleSizeRoutes)
	// Naming and Description Tags (#1358): /items/:id/custom-name and
	// /items/:id/custom-description, POST and DELETE.
	.route("/", itemTagRoutes)
	// Strangifiers and Strange Count Transfer Tools (#1358).
	.route("/", strangeRoutes)
	// The weapon kits: POST /items/:id/repair (#1658) and /reinforce (#1844).
	.route("/", weaponRepairRoutes)
	// Item upgrades: GET /items/:id/upgrades, POST /items/:id/enchant (#298) and
	// /items/:id/combine (#265).
	.route("/", upgradeRoutes)
	.get(
		"/items/:id/text",
		describe({
			errors: TEXT_ERRORS,
			response: textView,
			summary: "Your own text of a blank text item",
			tags: ["inventory"],
		}),
		requireUser,
		validate("param", idParam),
		async (c) => c.json(await getItemText(me(c), c.req.valid("param").id))
	)
	.put(
		"/items/:id/text",
		describe({
			description:
				"Sets the text a blank title, tag, message, death card or gravestone shows in game. Checked against the type's length, plain text rules and the staff imitation blocklist. Only Titan+ members write a Gravestone Message.",
			errors: [
				...TEXT_ERRORS,
				{ code: "INVALID_TEXT", status: 400 },
				{ code: "PLUS_REQUIRED", status: 403 },
			],
			response: textView,
			summary: "Write your own text on a blank text item",
			tags: ["inventory"],
		}),
		requireUser,
		itemActionLimit,
		validate("param", idParam),
		validate("json", textBody),
		async (c) =>
			c.json(
				await setItemText(
					me(c),
					c.req.valid("param").id,
					c.req.valid("json").text
				)
			)
	)
	.delete(
		"/items/:id/text",
		describe({
			errors: TEXT_ERRORS,
			response: textView,
			summary: "Remove your own text from a blank text item",
			tags: ["inventory"],
		}),
		requireUser,
		itemActionLimit,
		validate("param", idParam),
		async (c) => c.json(await clearItemText(me(c), c.req.valid("param").id))
	);
