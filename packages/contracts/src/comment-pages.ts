/**
 * The pages that are no post and still have comments (#1636). Their comments
 * hang under one row of `social_posts` per page, made with the first comment
 * (kind "page", `pageType` and `pageId`). No imports: client components use
 * this file directly.
 */
export const COMMENT_PAGE_TYPES = [
	"trade", // an Outpost post
	"event",
	"vote",
	"workshop", // a workshop submission, player missions too
	"collection", // a workshop collection
	"contract", // a workshop contract
	"coinflip", // by its number
	"jackpot", // one Super Jackpot round, by its number
	"lottery", // one lottery round, by its number
	"map", // by its name
	"item", // an Item Catalog page
	"balance", // a suggested weapon change
	"topic", // a public support topic, by its number (#166)
] as const;
export type CommentPageType = (typeof COMMENT_PAGE_TYPES)[number];
