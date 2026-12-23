/**
 * Link cards (#237): the request and response of GET /api/social/link-card.
 * Types and limits live in ./link-cards (zod-free, for client components).
 */
import { z } from "zod";

import { bountyHeadSchema } from "./bounty-head";
import { itemCopySchema } from "./item-copy";
import {
	LINK_CARD_DESCRIPTION_MAX,
	LINK_CARD_SITE_NAME_MAX,
	LINK_CARD_TITLE_MAX,
	LINK_CARD_URL_MAX,
} from "./link-cards";

export const linkCardQuerySchema = z.object({
	url: z
		.string()
		.trim()
		.min(1)
		.max(LINK_CARD_URL_MAX)
		.describe("The http(s) address a post links to."),
});

/** The item a card shows instead of the page's picture (#52). */
export const linkCardItemSchema = z.object({
	...itemCopySchema.shape,
	fn: z.string(),
	head: bountyHeadSchema,
	href: z.string(),
	id: z.string(),
	image: z.string(),
	name: z.string(),
	quality: z.string(),
	type: z.string(),
});

export const linkCardSchema = z.object({
	description: z.string().max(LINK_CARD_DESCRIPTION_MAX),
	domain: z.string(),
	image: z
		.object({
			height: z.number().int().nullable(),
			url: z.string(),
			width: z.number().int().nullable(),
		})
		.nullable(),
	item: linkCardItemSchema
		.optional()
		.describe(
			"Set for a titan.tf link to a Bounty Head: whose head it is, to draw it."
		),
	layout: z.enum(["compact", "large", "text"]),
	siteName: z.string().max(LINK_CARD_SITE_NAME_MAX).nullable(),
	title: z.string().max(LINK_CARD_TITLE_MAX),
	url: z.string(),
});

/** `card` is null when the page could not be read or says nothing to show. */
export const linkCardResponseSchema = z.object({
	card: linkCardSchema.nullable(),
});

export type LinkCardResponse = z.infer<typeof linkCardResponseSchema>;
export type LinkCardView = z.infer<typeof linkCardSchema>;

/** A new post's choice about its card (POST /api/social/posts and guild posts). */
export const linkCardChoiceSchema = z.object({
	linkCard: z
		.boolean()
		.optional()
		.describe("false: the author removed the link preview before posting."),
});

/** The same choice when a post is edited (PATCH /api/social/posts/:id). */
export const linkCardEditSchema = z.object({
	linkCard: z
		.boolean()
		.optional()
		.describe("Show or hide the link preview. Left out: it stays as it is."),
});
