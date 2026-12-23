// Item styles (#1678): turn one style of an item you own on or off (show its
// level, still colours, no effect). Free, and undone the same way. The service
// decides everything (ownership, what the copy offers); the route answers with
// the copy as it is now.
import { itemDefSchema } from "@hype/contracts/inventory-schemas";
import { ITEM_STYLES } from "@hype/contracts/item-styles";
import { Hono } from "hono";
import { z } from "zod";

import { type AppEnv, notFound, requireUser, validate } from "../../lib/http";
import { describe } from "../../lib/route-meta";
import { setItemStyle } from "../../services/inventory/item-styles";
import { inspectItem } from "../../services/inventory/queries";
import { refreshGameTitles } from "../../services/titles/game-tag";
import { idParam, itemActionLimit, me } from "./shared";

const styleId = z.enum(ITEM_STYLES);

const resultView = z.object({
	item: itemDefSchema.extend({
		count: z.number(),
		favourite: z.boolean(),
		id: z.string(),
		styles: z
			.object({
				level: z.number().int().nullable(),
				offered: z.array(styleId),
				picked: z.array(styleId),
			})
			.nullable(),
	}),
	message: z.string(),
});

const styleBody = z.object({ on: z.boolean(), style: styleId });

export const styleRoutes = new Hono<AppEnv>().put(
	"/items/:id/style",
	describe({
		description:
			"Turns one style of one of your items on or off, for free and as often as you like. `level` shows your real level after the name of a role title or a medal, `still` stops the moving colours of a title, `quiet` hides the effect of an Unusual title. A style the item has no use for is refused (NOT_OFFERED); turning one off always works. The styles stay with the item when it is traded.",
		errors: [
			{ code: "ITEM_NOT_FOUND", status: 404 },
			{ code: "NOT_OFFERED", status: 409 },
			{ code: "ITEM_WRAPPED", status: 409 },
			{ code: "ITEM_GONE", status: 409 },
		],
		response: resultView,
		summary: "Turn a style of an item on or off",
		tags: ["inventory"],
	}),
	requireUser,
	itemActionLimit,
	validate("param", idParam),
	validate("json", styleBody),
	async (c) => {
		const owner = me(c);
		const done = await setItemStyle({
			...owner,
			...c.req.valid("json"),
			itemId: c.req.valid("param").id,
		});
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
		return c.json({ item: shown.item, message: done.message });
	}
);
