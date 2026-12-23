/**
 * GET /api/social/profiles/:steamId/card: a player's Titan 3 ID card (#967).
 * The number is the order of their first Titan 3 activity (a sign-in on the
 * site or launcher, or a game on a Titan server, since the launch), stored
 * once (`user.titan3Number`) and never reused. Shared by the server (OpenAPI
 * response), the profile chip and dialog, and the link preview image.
 */
import { z } from "zod";

export { padMemberNumber } from "./member-card-limits";

/** The card's metal: rarer for earlier players. */
export const MEMBER_FINISHES = ["gold", "silver", "steel"] as const;
export type MemberFinish = (typeof MEMBER_FINISHES)[number];

/** Gold for #1 to #100, silver for #101 to #1000, steel after that. */
export function memberFinish(number: number): MemberFinish {
	if (number <= 100) {
		return "gold";
	}
	return number <= 1000 ? "silver" : "steel";
}

export const memberCardResponseSchema = z.object({
	/** Null until the player has a number. */
	finish: z.enum(MEMBER_FINISHES).nullable(),
	/**
	 * First Titan 3 activity (ISO 8601): the date the number is for. Null
	 * until the player has a number, and on a private profile.
	 */
	firstPlayedAt: z.string().nullable(),
	/** The display name without colour codes or tags. */
	name: z.string(),
	/**
	 * Titan 3 number, from 1. Null until the player's first activity since the
	 * launch: they are not numbered yet (a sign-in or a game gets the next one).
	 */
	number: z.number().int().min(1).nullable(),
	/** "Player", "Titan+", "Mod", "Admin" or "Chief Admin" (the site's badge). */
	role: z.string(),
	steamId: z.string(),
	/** Players numbered so far: "No. 12 of <total>". */
	total: z.number().int().min(0),
});
export type MemberCardResponse = z.infer<typeof memberCardResponseSchema>;
