// Domain contract: the website notifications of a player in game (#1933),
// part of the players-chat domain (ARCHITECTURE.md §15.2), for `!inbox`.
//
// The same rows, search and read state as titan.tf/notifications. The game
// server's token acts for a player who is on it (private read rule: the server
// may read private data and the player has a session on it).
// - `GET /players/:steamId64/inbox` lists them, newest first;
// - `POST /players/:steamId64/inbox/read` marks one read, or every one with
//   `all` (#2029). Safe to repeat.
import { z } from "zod";

import { ObjectIdString, UnixSeconds } from "../common";

/** `GET /players/:steamId64/inbox` */
export const GameInboxQuery = z.object({
	/** `nextCursor` of the page before. */
	cursor: z.string().max(200).optional(),
	limit: z.coerce.number().int().min(1).max(10).default(5),
	/** Only notifications with these words, read as the website's search does. */
	q: z.string().trim().max(80).optional(),
});
export type GameInboxQuery = z.infer<typeof GameInboxQuery>;

/** One notification, in plain words. */
export const GameInboxItem = z.object({
	at: UnixSeconds,
	id: z.string(),
	/** What it is about, as a path of the website ("" when there is no page). */
	link: z.string(),
	read: z.boolean(),
	/** The whole text, on one line. */
	text: z.string(),
	/** Its heading ("" when the text says who did what). */
	title: z.string(),
});
export type GameInboxItem = z.infer<typeof GameInboxItem>;

export const GameInboxResponse = z.object({
	items: z.array(GameInboxItem),
	nextCursor: z.string().nullable(),
	/** Every unread notification of the player, whatever the search. */
	unread: z.number().int().min(0),
});
export type GameInboxResponse = z.infer<typeof GameInboxResponse>;

export const GameInboxReadBody = z.union([
	z.object({ id: ObjectIdString }),
	z.object({ all: z.literal(true) }),
]);
export type GameInboxReadBody = z.infer<typeof GameInboxReadBody>;

export const GameInboxReadResult = z.object({
	/** Notifications still unread after this. */
	unread: z.number().int().min(0),
});
export type GameInboxReadResult = z.infer<typeof GameInboxReadResult>;
