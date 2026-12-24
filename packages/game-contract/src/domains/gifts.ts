// Domain contract: the gifts waiting for a player in game (#1934), part of
// the players-chat domain (ARCHITECTURE.md §15.2), for `!gifts`.
//
// Every gift the website lets a player open or accept: birthday presents,
// the Secret Santa parcel, presents in the inventory made with a Gift Wrap,
// and trade offers that ask for nothing back. The website's own services
// decide what is there and hand it over.
// - `GET /players/:steamId64/gifts` lists them;
// - `POST /players/:steamId64/gifts/open` opens one. Safe to repeat: a gift
//   that is open already answers `already` with its contents, and gives
//   nothing.
import { z } from "zod";

import { ObjectIdString } from "../common";

/** Most gifts in one answer. */
export const GAME_GIFTS_MAX = 40;

export const GAME_GIFT_KINDS = ["birthday", "santa", "wrap", "offer"] as const;
export const GameGiftKind = z.enum(GAME_GIFT_KINDS);
export type GameGiftKind = z.infer<typeof GameGiftKind>;

/** One gift that waits. */
export const GameGift = z.object({
	/** Who gave it; the Secret Santa stays secret until it is opened. */
	from: z.string(),
	id: ObjectIdString,
	kind: GameGiftKind,
	/** What kind of gift it is, in plain words. */
	label: z.string(),
});
export type GameGift = z.infer<typeof GameGift>;

/** `GET /players/:steamId64/gifts` */
export const GameGiftsResponse = z.object({
	items: z.array(GameGift).max(GAME_GIFTS_MAX),
});
export type GameGiftsResponse = z.infer<typeof GameGiftsResponse>;

export const GameGiftOpenBody = z.object({
	id: ObjectIdString,
	kind: GameGiftKind,
});
export type GameGiftOpenBody = z.infer<typeof GameGiftOpenBody>;

export const GameGiftOpenResult = z.object({
	/** What was in it, on one line; "" when it did not open. */
	contents: z.string(),
	from: z.string(),
	/** What became of it, in one sentence. */
	message: z.string(),
	/** What the giver wrote with it ("" for nothing). */
	note: z.string(),
	/**
	 * - `opened`: the contents are the player's now;
	 * - `already`: it was open before this request; nothing was given;
	 * - `gone`: no such gift waits for this player;
	 * - `refused`: the website's rules say no; `message` says why, and the gift
	 *   still waits;
	 * - `banned`, `not_linked`: the account cannot open gifts.
	 */
	status: z.enum([
		"opened",
		"already",
		"gone",
		"refused",
		"banned",
		"not_linked",
	]),
});
export type GameGiftOpenResult = z.infer<typeof GameGiftOpenResult>;
