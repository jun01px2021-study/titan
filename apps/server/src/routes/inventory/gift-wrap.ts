// Gift Wrap (#1351): wrap one of your items into a present with a Gift Wrap
// from the shop, unwrap a present you hold, or send it to a player as a gift
// (#1778). Presents also go in trade offers; the services decide everything.
import type { WrappableItem, WrappableList } from "@hype/contracts/gift-wrap";
import { itemCopySchema } from "@hype/contracts/item-copy";
import { Hono } from "hono";
import { z } from "zod";

import { type AppEnv, objectId, requireUser, validate } from "../../lib/http";
import { idempotent } from "../../lib/idempotency";
import { describe } from "../../lib/route-meta";
import { sendCheck, sendPresent } from "../../services/inventory/gift-send";
import {
	giftWrapState,
	unwrapItem,
	wrapItem,
} from "../../services/inventory/gift-wrap";
import { listWrappable } from "../../services/inventory/gift-wrap-list";
import { idParam, itemActionLimit, me } from "./shared";

const giverView = z
	.object({
		avatar: z.string(),
		name: z.string(),
		nameColor: z.string(),
		steamId: z.string().nullable(),
	})
	.nullable();

const wrapView = z.object({
	at: z.string(),
	by: giverView,
	self: z.boolean(),
});

const stateView = z.object({
	blocked: z.string().nullable(),
	takesOff: z.boolean(),
	wrap: wrapView.nullable(),
	wraps: z.number(),
});

const resultView = z.object({ itemId: z.string(), message: z.string() });

const sendView = z.object({ blocked: z.string().nullable() });

const wrappableItem: z.ZodType<WrappableItem> = z.object({
	...itemCopySchema.shape,
	addedAt: z.string(),
	id: z.string(),
	image: z.string(),
	itemId: z.string(),
	name: z.string(),
	quality: z.string(),
	type: z.string(),
});

const wrappableList: z.ZodType<WrappableList> = z.object({
	items: z.array(wrappableItem),
});

const ERRORS = [{ code: "ITEM_NOT_FOUND", status: 404 }];

export const giftWrapRoutes = new Hono<AppEnv>()
	.get(
		"/wrappable",
		describe({
			response: wrappableList,
			summary: "Your items that can be wrapped with a Gift Wrap (newest first)",
			tags: ["inventory"],
		}),
		requireUser,
		async (c) => {
			const body: WrappableList = { items: await listWrappable(me(c)) };
			return c.json(body);
		}
	)
	.get(
		"/items/:id/wrap",
		describe({
			errors: ERRORS,
			response: stateView,
			summary: "Whether one of your items can be wrapped, or the present it is",
			tags: ["inventory"],
		}),
		requireUser,
		validate("param", idParam),
		async (c) => {
			const user = c.get("user");
			return c.json(
				await giftWrapState(
					me(c),
					c.req.valid("param").id,
					user ? { id: user.id, role: user.role } : null
				)
			);
		}
	)
	.post(
		"/items/:id/wrap",
		describe({
			description:
				"Spends one of your Gift Wraps to turn this item into a present that you can send or trade. Favourited, untradable and already wrapped items are refused; an equipped item is taken off.",
			errors: [
				...ERRORS,
				{ code: "NOT_WRAPPABLE", status: 409 },
				{ code: "NO_GIFT_WRAP", status: 409 },
				{ code: "ITEM_GONE", status: 409 },
			],
			response: resultView,
			summary: "Wrap an item with a Gift Wrap",
			tags: ["inventory"],
		}),
		requireUser,
		itemActionLimit,
		idempotent(),
		validate("param", idParam),
		async (c) => c.json(await wrapItem(me(c), c.req.valid("param").id))
	)
	.post(
		"/items/:id/unwrap",
		describe({
			description:
				"Opens a present you hold. Wrapped by another player, the item then shows that they gave it to you.",
			errors: [...ERRORS, { code: "NOT_WRAPPED", status: 409 }],
			response: resultView,
			summary: "Unwrap a present",
			tags: ["inventory"],
		}),
		requireUser,
		itemActionLimit,
		idempotent(),
		validate("param", idParam),
		async (c) => c.json(await unwrapItem(me(c), c.req.valid("param").id))
	)
	.get(
		"/items/:id/send-gift",
		describe({
			errors: ERRORS,
			response: sendView,
			summary: "Whether a present you hold can be sent to a player",
			tags: ["inventory"],
		}),
		requireUser,
		validate("param", idParam),
		validate("query", z.object({ to: objectId })),
		async (c) =>
			c.json(
				await sendCheck(me(c), c.req.valid("param").id, c.req.valid("query").to)
			)
	)
	.post(
		"/items/:id/send-gift",
		describe({
			description:
				"Gives a present you hold to another player at once: they accept nothing and nothing is asked in return. Refused when either of you blocked the other, when an account is banned from trading, and when they only take gifts from friends.",
			errors: [
				...ERRORS,
				{ code: "SELF", status: 400 },
				{ code: "BLOCKED", status: 403 },
				{ code: "GIFTS_CLOSED", status: 403 },
				{ code: "RECEIVER_NOT_FOUND", status: 404 },
				{ code: "NOT_WRAPPED", status: 409 },
				{ code: "NOT_GIVABLE", status: 409 },
				{ code: "PARTNER_BANNED", status: 409 },
				{ code: "ITEM_GONE", status: 409 },
			],
			response: resultView,
			summary: "Send a present to a player as a gift",
			tags: ["inventory"],
		}),
		requireUser,
		itemActionLimit,
		idempotent(),
		validate("param", idParam),
		validate("json", z.object({ recipientId: objectId })),
		async (c) =>
			c.json(
				await sendPresent(
					me(c),
					c.req.valid("param").id,
					c.req.valid("json").recipientId
				)
			)
	);
