/**
 * Drafts of posts (#240): request and response shapes of
 * `/api/social/drafts`. A draft is saved to the writer's account under an id
 * the browser makes, so saving again (also while the page closes) updates the
 * same draft. Only the writer can read, change or delete it. The path and
 * limits are in ./social-limits, for client code without zod.
 */
import { z } from "zod";

import { LINK_CARD_URL_MAX } from "./link-cards";
import { REPLY_AUDIENCES } from "./social";
import {
	POST_AUDIENCES,
	POST_DRAFT_PICTURES_MAX,
	POST_MAX_LENGTH,
} from "./social-limits";

const webAddress = z.url({ protocol: /^https?$/ }).max(2048);

/** The writer closed the preview of this link. */
const cardOff = z.string().max(LINK_CARD_URL_MAX).nullable();

export const postDraftSchema = z.object({
	/** Replies wait for the writer's approval. */
	approveReplies: z.boolean(),
	/** Who the post is for, so a guild post never comes back as a public one. */
	audience: z.enum(POST_AUDIENCES),
	cardOff: z.string().nullable(),
	/** Whose guestbook it is for (null: an ordinary post). `steamId` is "" when that player is gone. */
	guestbook: z.object({ name: z.string(), steamId: z.string() }).nullable(),
	id: z.string(),
	/** Addresses of the attached pictures, in order. */
	pictures: z.array(z.string()),
	replyAudience: z.enum(REPLY_AUDIENCES),
	text: z.string(),
	updatedAt: z.string(),
});
export type PostDraft = z.infer<typeof postDraftSchema>;

/** The writer's drafts, last saved first. */
export const postDraftListSchema = z.object({
	items: z.array(postDraftSchema),
});
export type PostDraftList = z.infer<typeof postDraftListSchema>;

/** The whole draft as it stands; needs text or a picture. */
export const postDraftBodySchema = z
	.object({
		approveReplies: z.boolean().default(false),
		audience: z.enum(POST_AUDIENCES).default("public"),
		cardOff,
		guestbookSteamId: z
			.string()
			.regex(/^\d{17}$/, "Invalid SteamID64")
			.nullable(),
		pictures: z.array(webAddress).max(POST_DRAFT_PICTURES_MAX),
		replyAudience: z.enum(REPLY_AUDIENCES).default("anyone"),
		text: z.string().max(POST_MAX_LENGTH),
	})
	.refine((body) => body.text.trim() !== "" || body.pictures.length > 0, {
		message: "A draft needs text or a picture.",
		path: ["text"],
	});
export type PostDraftBody = z.infer<typeof postDraftBodySchema>;
/** What a client sends: the post options may be left out. */
export type PostDraftInput = z.input<typeof postDraftBodySchema>;

export const postDraftRemovedSchema = z.object({ removed: z.literal(true) });
export type PostDraftRemoved = z.infer<typeof postDraftRemovedSchema>;
