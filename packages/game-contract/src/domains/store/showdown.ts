// Store domain: the Showdown (#274), a consumable that challenges an enemy
// player to a 1v1 in the middle of a normal round. The item is a plain
// `store.consume`, sent once the opponent accepted; titan-consumables
// (showdown.sp) runs the fight and reports the winner here. Not one of the
// casino duels: no stake, the loser loses nothing and titan pays the XP.
// Re-exported by domains/store.ts.
import { z } from "zod";
import { EventId, SteamId64 } from "../../common";
import { defineEvent } from "../../registry";

export const SHOWDOWN_FUNCTION = "Item_Showdown";

/** XP of a rewarded win, without boosts. */
export const SHOWDOWN_WIN_XP = 5000;

/** Every limit below counts the rewarded wins of this many hours. */
export const SHOWDOWN_LIMIT_HOURS = 24;
/** Rewarded wins of one player. */
export const SHOWDOWN_WINS_MAX = 5;
/** Rewarded wins against one player, whoever wins: a player others farm. */
export const SHOWDOWN_LOSSES_MAX = 3;
/** The opponent's lowest level (lifetime XP): a new second account pays nothing. */
export const SHOWDOWN_OPPONENT_LEVEL = 10;

/** The win must happen within this many seconds of the consume (the fight takes at most 90). */
export const SHOWDOWN_WIN_WINDOW_SECONDS = 300;

export const StoreShowdownWinPayload = z.object({
	/** The `store.consume` that started the Showdown, by the winner or the loser. */
	consumeEventId: EventId,
	loserSteamId: SteamId64,
	/** How long the fight took. */
	seconds: z.number().int().min(0).max(SHOWDOWN_WIN_WINDOW_SECONDS),
});
export type StoreShowdownWinPayload = z.infer<typeof StoreShowdownWinPayload>;

export const StoreShowdownWinResult = z.object({
	/** Player-facing summary (plain text): the XP, or why there is none. */
	message: z.string(),
	rewarded: z.boolean(),
	/** XP added to the score (0 when not rewarded). */
	xp: z.number().int().min(0),
});
export type StoreShowdownWinResult = z.infer<typeof StoreShowdownWinResult>;

export const storeShowdownWin = defineEvent({
	class: "value",
	description:
		"The player won a Showdown (#274). `consumeEventId` must be an applied `store.consume` of `Item_Showdown` by one of the two, from the same install, not refunded and at most 300 s old (SHOWDOWN_NOT_FOUND, SHOWDOWN_EXPIRED); it pays once (SHOWDOWN_CLAIMED). The winner gets 5,000 XP without boosts. `rewarded` is false, with the reason in `message`, when in the last 24 hours the winner already got XP for 5 Showdowns, the same two players already had a rewarded one, or the loser lost 3 rewarded ones, and when the loser is below level 10 or on the same titan.tf account.",
	domain: "store",
	emitters: ["titan-consumables"],
	limits: { perPlayerPerMinute: 5, perServerPerMinute: 10 },
	payload: StoreShowdownWinPayload,
	referencedPlayers: (p) => [p.loserSteamId],
	result: StoreShowdownWinResult,
	type: "store.showdown.win",
});
