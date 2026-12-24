// Domain contract: players-chat, the likes of the in-game news (#341). The
// plugin's `!news` menu reads and sets the likes of the website post an item
// links to (apps/server services/servers/news-likes.ts).
//
// After changing this file run `bun run game:gen-docs`.
import { z } from "zod";

import { ObjectIdString } from "../common";

/**
 * `GET /players/:id/news`: the in-game news (`!news`) with the website likes
 * of each item. An item whose link is a titan.tf blog post, patch note or
 * activity post is `likeable`: its likes are that post's likes on the site.
 */
export const PlayerNewsItem = z.object({
	body: z.string(),
	id: ObjectIdString,
	likeable: z.boolean(),
	likeCount: z.number().int().min(0),
	/** Whether this player liked the linked post (false when not likeable). */
	liked: z.boolean(),
	link: z.string(),
	startsAt: z.string().nullable(),
	title: z.string(),
});
export type PlayerNewsItem = z.infer<typeof PlayerNewsItem>;
export const PlayerNewsResponse = z.object({ items: z.array(PlayerNewsItem) });
export type PlayerNewsResponse = z.infer<typeof PlayerNewsResponse>;

/** `POST /players/:id/news/:newsId/like`: like or unlike (idempotent set). */
export const PlayerNewsLikeBody = z.object({ liked: z.boolean() });
export const PlayerNewsLikeResponse = z.object({
	likeCount: z.number().int().min(0),
	liked: z.boolean(),
});
export type PlayerNewsLikeResponse = z.infer<typeof PlayerNewsLikeResponse>;
