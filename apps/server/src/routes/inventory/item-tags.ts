// The Naming Tag and the Description Tag (#1358): write your own name or text on
// one of your items, or take it off. The service decides everything (ownership,
// the item, the tool, the words); every route answers with the copy as it is
// now, like Paint Cans (./paint.ts). Moderators can take a text off any item,
// with a reason (../../services/inventory/item-tag-takedown.ts).
import { staffReasonSchema } from "@hype/contracts/admin";
import { itemDefSchema } from "@hype/contracts/inventory-schemas";
import { ITEM_TAGS, type ItemTagKind } from "@hype/contracts/item-tags";
import { Hono } from "hono";
import { z } from "zod";

import {
	type AppEnv,
	objectId,
	requireRole,
	requireUser,
	validate,
} from "../../lib/http";
import { idempotent } from "../../lib/idempotency";
import { describe } from "../../lib/route-meta";
import { takeDownItemTag } from "../../services/inventory/item-tag-takedown";
import { clearItemTag, writeItemTag } from "../../services/inventory/item-tags";
import { actorOf } from "../admin/shared";
import { idParam, itemActionLimit, me } from "./shared";
import { toolAnswer } from "./tool-answer";

const resultView = z.object({
	item: itemDefSchema.extend({
		count: z.number(),
		customName: z.string().nullable(),
		customText: z.string().nullable(),
		favourite: z.boolean(),
		id: z.string(),
	}),
	message: z.string(),
});

/** Generous transport cap; the tag's own limit is checked by the service. */
const tagBody = z.object({ text: z.string().max(400), toolId: objectId });

const ERRORS = [
	{ code: "ITEM_NOT_FOUND", status: 404 },
	{ code: "NOT_TAGGABLE", status: 409 },
	{ code: "ITEM_WRAPPED", status: 409 },
	{ code: "ITEM_GONE", status: 409 },
];

const WORDS = {
	description: { clear: "Remove your description from an item", what: "line" },
	name: { clear: "Give an item its own name back", what: "name" },
} satisfies Record<ItemTagKind, object>;

function tagRoutes(kind: ItemTagKind) {
	const { maxLength, path, type } = ITEM_TAGS[kind];
	const { clear, what } = WORDS[kind];
	return new Hono<AppEnv>()
		.post(
			`/items/:id/${path}`,
			describe({
				description: `Spends one of your ${type}s to write \`text\` as the ${what} of one of your items, up to ${maxLength} characters of plain text. It is shown in quotes. Writing on an item that has one replaces it.`,
				errors: [
					...ERRORS,
					{ code: "NOT_AN_ITEM_TAG", status: 400 },
					{ code: "INVALID_ITEM_TAG", status: 400 },
				],
				response: resultView,
				summary: `Write a ${what} on an item with a ${type}`,
				tags: ["inventory"],
			}),
			requireUser,
			itemActionLimit,
			idempotent(),
			validate("param", idParam),
			validate("json", tagBody),
			async (c) => {
				const { text, toolId } = c.req.valid("json");
				const itemId = c.req.valid("param").id;
				const done = await writeItemTag(
					kind,
					{ ...me(c), itemId, toolId },
					text
				);
				return c.json(await toolAnswer(c, done));
			}
		)
		.delete(
			`/items/:id/${path}`,
			describe({
				description: `Removes the ${what} you wrote on one of your items. The ${type} is not given back.`,
				errors: [...ERRORS, { code: "NOT_TAGGED", status: 409 }],
				response: resultView,
				summary: clear,
				tags: ["inventory"],
			}),
			requireUser,
			itemActionLimit,
			idempotent(),
			validate("param", idParam),
			async (c) => {
				const done = await clearItemTag(kind, {
					...me(c),
					itemId: c.req.valid("param").id,
				});
				return c.json(await toolAnswer(c, done));
			}
		)
		.post(
			`/items/:id/${path}/takedown`,
			describe({
				description: `Removes the ${what} a player wrote on an item, whoever owns it. The staff log keeps the text and the owner is told the reason. The ${type} is not given back.`,
				errors: [
					{ code: "CANNOT_MODIFY_SELF", status: 400 },
					{ code: "ITEM_NOT_FOUND", status: 404 },
					{ code: "ITEM_WRAPPED", status: 409 },
					{ code: "ITEM_GONE", status: 409 },
					{ code: "NOT_TAGGED", status: 409 },
				],
				response: z.object({ message: z.string() }),
				summary: `Remove a player's ${what} from an item (staff, with a reason)`,
				tags: ["inventory"],
			}),
			requireRole("mod"),
			idempotent(),
			validate("param", idParam),
			validate("json", staffReasonSchema),
			async (c) =>
				c.json(
					await takeDownItemTag(
						actorOf(c),
						kind,
						c.req.valid("param").id,
						c.req.valid("json").reason
					)
				)
		);
}

export const itemTagRoutes = new Hono<AppEnv>()
	.route("/", tagRoutes("name"))
	.route("/", tagRoutes("description"));
