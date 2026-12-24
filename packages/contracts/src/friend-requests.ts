/**
 * Friends list and friend requests (#149): request and response shapes of
 * `/api/social/friends`. Friends are two players who follow each other. A
 * friend request is a follow that also asks for a follow back, so there is no
 * second relation beside `social_follows`. The age a friendship needs for
 * farm watering and gifts is in `./friends` and is not part of this.
 */
import { z } from "zod";

import {
	type FollowListEntry,
	followListEntrySchema,
	followStatusSchema,
} from "./follows";

/** Rows per page of a friends list and of the two request lists. */
export const FRIEND_LIST_PAGE = 30;

/** One "sent you a friend request" notification per pair in this many days. */
export const FRIEND_REQUEST_NOTICE_DAYS = 30;

/** For this many days after a decline, a new request from them stays hidden. */
export const FRIEND_DECLINE_DAYS = 30;

/** Who may see a player's friends, followers and following lists. */
export const FRIENDS_LIST_AUDIENCES = [
	"everyone",
	"friends",
	"private",
] as const;
export type FriendsListAudience = (typeof FRIENDS_LIST_AUDIENCES)[number];

/** What stands between the viewer and a player. */
export const FRIEND_STATES = ["friends", "none", "received", "sent"] as const;
export type FriendState = (typeof FRIEND_STATES)[number];

/**
 * The follow state with the friend state on top. `mutualSince` is the day the
 * friendship started. A declined request still reads `sent` for its sender.
 */
export const friendStatusSchema = followStatusSchema.extend({
	/** When the open request was sent (`sent` and `received` only). */
	askedAt: z.string().nullable(),
	state: z.enum(FRIEND_STATES),
});
export type FriendStatus = z.infer<typeof friendStatusSchema>;

export const FRIEND_REQUEST_KINDS = ["received", "sent"] as const;
export type FriendRequestKind = (typeof FRIEND_REQUEST_KINDS)[number];

/**
 * A page of friends (`since`: friends since) or of requests (`since`: when it
 * was sent), newest first. `total` counts the whole list.
 */
export const friendListPageSchema = z.object({
	items: z.array(followListEntrySchema),
	nextCursor: z.string().nullable(),
	total: z.number().int().nonnegative(),
});

export interface FriendListPage<Player>
	extends Omit<z.infer<typeof friendListPageSchema>, "items"> {
	items: FollowListEntry<Player>[];
}
