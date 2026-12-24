// The upgrades of one of your copies: enchant it to the next rarity (#298) and
// combine its duplicates into it (#265). Trading up is a craft
// (../blueprints.ts, #342).
import {
	combineBodySchema,
	combineResultSchema,
	enchantBodySchema,
	enchantResultSchema,
	itemUpgradesSchema,
	UPGRADE_CHANGED,
} from "@hype/contracts/item-upgrade-schema";
import { Hono } from "hono";

import { type AppEnv, requireUser, validate } from "../../lib/http";
import { idempotent } from "../../lib/idempotency";
import { describe, type RouteError } from "../../lib/route-meta";
import { combineItems, combineView } from "../../services/inventory/combine";
import { enchantItem, enchantView } from "../../services/inventory/enchant";
import { loadOwned } from "../../services/inventory/items";
import { idParam, itemActionLimit, me } from "./shared";

const UPGRADE_ERRORS: RouteError[] = [
	{ code: "ITEM_NOT_FOUND", status: 404 },
	{ code: "NOT_UPGRADEABLE", status: 400 },
	{ code: "UPGRADE_BLOCKED", status: 409 },
	{ code: UPGRADE_CHANGED, status: 409 },
];

const tags = ["inventory"];

export const upgradeRoutes = new Hono<AppEnv>()
	.get(
		"/items/:id/upgrades",
		describe({
			description:
				"What one of your copies can be enchanted into, with the price and the chance, and which of your other copies can be combined into it, with the XP each gives. A part is null for an item it is not for; `closed` says why it can not be done right now.",
			errors: [{ code: "ITEM_NOT_FOUND", status: 404 }],
			response: itemUpgradesSchema,
			summary: "The upgrades of one of your items",
			tags,
		}),
		requireUser,
		validate("param", idParam),
		async (c) => {
			const owned = await loadOwned(me(c), c.req.valid("param").id);
			const [combine, enchant] = await Promise.all([
				combineView(owned),
				enchantView(owned),
			]);
			return c.json({ combine, enchant });
		}
	)
	.post(
		"/items/:id/enchant",
		describe({
			description:
				"Pays credits for a chance that the copy goes up one rarity, up to Mythic. The server rolls. It stays the same copy, with its number and history; when it does not work, only the credits are gone. `cost` is the price you saw: another one by now is refused.",
			errors: [...UPGRADE_ERRORS, { code: "INSUFFICIENT_FUNDS", status: 400 }],
			response: enchantResultSchema,
			summary: "Enchant one of your items to the next rarity",
			tags,
		}),
		requireUser,
		itemActionLimit,
		idempotent(),
		validate("param", idParam),
		validate("json", enchantBodySchema),
		async (c) =>
			c.json(
				await enchantItem(
					me(c),
					c.req.valid("param").id,
					c.req.valid("json").cost
				)
			)
	)
	.post(
		"/items/:id/combine",
		describe({
			description:
				"Uses up your other copies of the same item (`copies`, inventory ids) and gives this one their XP. Not for copies that are equipped, a favourite, in a trade, wrapped, Shiny or changed (paint, a name, a kill count). When one of them can no longer be used, nothing changes.",
			errors: UPGRADE_ERRORS,
			response: combineResultSchema,
			summary: "Combine duplicates into one of your items",
			tags,
		}),
		requireUser,
		itemActionLimit,
		idempotent(),
		validate("param", idParam),
		validate("json", combineBodySchema),
		async (c) =>
			c.json(
				await combineItems(
					me(c),
					c.req.valid("param").id,
					c.req.valid("json").copies
				)
			)
	);
