// Community titles (#192): Community Manager, Map Designer... A title is only
// a label. It is a title item like every other one (./title-keys.ts, family
// "community"): it gives no role, no staff access and no SourceMod flag, and
// no code may read one to decide what a player can do. The owners (root) give
// and take them by hand and keep the list. The ones below are there from the
// start; the owners add others in the admin portal.
import { z } from "zod";

import { staffReasonSchema } from "./admin";
import { COMMUNITY_TITLE_SLUG } from "./title-keys";

/** The titles the list starts with, in the colour they are made in. */
export const COMMUNITY_TITLES: readonly { color: string; name: string }[] = [
	{ color: "FFB347", name: "Community Manager" },
	{ color: "8C9EFF", name: "Discord Manager" },
	{ color: "35D6BE", name: "Stats Rebalancer" },
	{ color: "E0A96D", name: "Workshop Manager" },
	{ color: "9BDD5C", name: "Map Designer" },
	{ color: "FF8FC7", name: "SFM Artist" },
];

export const COMMUNITY_TITLE_MIN = 2;
export const COMMUNITY_TITLE_MAX = 32;

/** Letters, digits, spaces and a few signs; it starts with a letter or digit. */
export const COMMUNITY_TITLE_NAME = /^[A-Za-z0-9][A-Za-z0-9 &'.-]*$/;

/** The part of a community title's key after "community.": "map-designer". */
export const communityTitleParamSchema = z.object({
	title: z.string().regex(COMMUNITY_TITLE_SLUG),
});

/** POST /api/admin/community-titles: a new title on the list. */
export const communityTitleInputSchema = staffReasonSchema.extend({
	/** 6 hex digits, with or without "#". */
	color: z.string().regex(/^#?[0-9A-Fa-f]{6}$/),
	name: z
		.string()
		.trim()
		.min(COMMUNITY_TITLE_MIN)
		.max(COMMUNITY_TITLE_MAX)
		.regex(COMMUNITY_TITLE_NAME),
});
export type CommunityTitleInput = z.infer<typeof communityTitleInputSchema>;

export const communityTitleSchema = z.object({
	/** The store item, where the owners rename or recolour the title. */
	itemId: z.string(),
	/** The colour or gradient of the title item. */
	look: z.string(),
	name: z.string(),
	/** The part of its key after "community.". */
	title: z.string(),
});
export type CommunityTitle = z.infer<typeof communityTitleSchema>;

/** One title of the list, and since when the player holds it. */
export const playerCommunityTitleSchema = communityTitleSchema.extend({
	/** Null while the player does not hold it. */
	since: z.string().nullable(),
});
export type PlayerCommunityTitle = z.infer<typeof playerCommunityTitleSchema>;

/** GET|PUT|DELETE /api/admin/users/:id/community-titles[/:title] */
export const playerCommunityTitlesSchema = z.object({
	titles: z.array(playerCommunityTitleSchema),
});
export type PlayerCommunityTitles = z.infer<typeof playerCommunityTitlesSchema>;
