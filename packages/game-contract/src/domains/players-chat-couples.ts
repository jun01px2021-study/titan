// Domain contract: players-chat, built-in weddings (#764). titan-chat's
// `!marry`, `!proposals`, `!revoke`, `!divorce` and `!couples` and the couple
// score / time-together counters. Mongo `Marriage` and `MarriageProposal` are
// the only source of truth (the website's couples board and profile card read
// them too).
//
// After changing this file run `bun run game:gen-sp` and `bun run game:gen-docs`.
import { z } from "zod";

import { SteamId64 } from "../common";
import { defineCounterPrefix, defineEvent } from "../registry";

/*
 * Built-in weddings (#764): titan-chat's `!marry`, `!proposals`, `!revoke`,
 * `!divorce` write Mongo `Marriage` / `MarriageProposal` through these
 * events and `social.divorce` (players-chat.ts), on official servers only:
 * any token can start a session for anyone. The answer tells the plugin what
 * happened so it can print it; nothing is rejected for business reasons.
 */
export const WEDDING_OUTCOMES = [
	/** Done: proposed, married, declined or cancelled. */
	"ok",
	/** The acting player is already married. */
	"married",
	/** The other player is already married. */
	"partnerMarried",
	/** `social.accept` / `social.decline` / `social.cancelProposal`: no such proposal. */
	"noProposal",
	/** `social.propose`: that player already has this proposal. */
	"duplicate",
	/** `social.propose`: that player proposed first, so they are now married. */
	"accepted",
	/** A community or dev server: nothing is recorded. */
	"unofficial",
] as const;
export type WeddingOutcome = (typeof WEDDING_OUTCOMES)[number];
const WeddingResult = z.object({ outcome: z.enum(WEDDING_OUTCOMES) });

export const socialPropose = defineEvent({
	class: "social",
	description:
		"`!marry` (#764): the acting player proposes to a present player. Stores one `MarriageProposal` (a player has at most one open proposal: a new one replaces their older one). When the other player had already proposed to the acting player they are married at once (`accepted`, same effect as `social.accept`). `married` / `partnerMarried` when either is already married, `duplicate` when the same proposal is open.",
	domain: "players-chat",
	emitters: ["titan-chat"],
	limits: { perPlayerPerMinute: 6 },
	payload: z.object({ partnerSteamId: SteamId64 }),
	referencedPlayers: (p) => [p.partnerSteamId],
	result: WeddingResult,
	type: "social.propose",
});

export const socialAccept = defineEvent({
	class: "social",
	description:
		"`!proposals` → Accept (#764): the acting player accepts the open proposal of `partnerSteamId` (who may be offline or on another server). Records the couple as a `Marriage` (proposer = partner 1, since = occurredAt, score and time together 0), removes every proposal of both players and posts one public `social.wedding` activity-feed entry. `noProposal` when there is no such proposal, `married` / `partnerMarried` when either is married by now.",
	domain: "players-chat",
	emitters: ["titan-chat"],
	limits: { perPlayerPerMinute: 6 },
	payload: z.object({ partnerSteamId: SteamId64 }),
	result: WeddingResult,
	type: "social.accept",
});

export const socialDecline = defineEvent({
	class: "social",
	description:
		"`!proposals` → Decline (#764): removes the open proposal of `partnerSteamId` to the acting player (`noProposal` when there is none).",
	domain: "players-chat",
	emitters: ["titan-chat"],
	limits: { perPlayerPerMinute: 10 },
	payload: z.object({ partnerSteamId: SteamId64 }),
	result: WeddingResult,
	type: "social.decline",
});

export const socialCancelProposal = defineEvent({
	class: "social",
	description:
		"`!revoke` (#764): the acting player takes back their open proposal (`noProposal` when they have none).",
	domain: "players-chat",
	emitters: ["titan-chat"],
	limits: { perPlayerPerMinute: 10 },
	payload: z.object({}).strict(),
	result: WeddingResult,
	type: "social.cancelProposal",
});

/** One partner of a couple in the read endpoints (#764). */
export const CouplePartner = z.object({
	name: z.string(),
	steamId: SteamId64,
});

/** `GET /players/:id/couple`: a player's marriage and open proposals (#764). */
export const PlayerCoupleResponse = z.object({
	couple: z
		.object({
			partner: CouplePartner,
			/** Place on the couples leaderboard (score, then oldest). */
			rank: z.number().int().min(1),
			score: z.number().int().min(0),
			/** Seconds both partners played on the same server. */
			seconds: z.number().int().min(0),
			/** Wedding date, unix seconds. */
			since: z.number().int(),
		})
		.nullable(),
	/** Proposals to this player, newest first (at most 10). */
	incoming: z.array(CouplePartner),
	/** This player's own open proposal. */
	outgoing: CouplePartner.nullable(),
});
export type PlayerCoupleResponse = z.infer<typeof PlayerCoupleResponse>;

/** `GET /couples/top?page=&size=`: the in-game `!couples` menu (#764), in the website board's order. */
export const CouplesTopQuery = z.object({
	page: z.coerce.number().int().min(0).max(1000).default(0),
	size: z.coerce.number().int().min(1).max(25).default(6),
});

export const CouplesTopResponse = z.object({
	hasMore: z.boolean(),
	items: z.array(
		z.object({
			partners: z.tuple([CouplePartner, CouplePartner]),
			rank: z.number().int().min(1),
			score: z.number().int().min(0),
			seconds: z.number().int().min(0),
			since: z.number().int(),
		})
	),
});
export type CouplesTopResponse = z.infer<typeof CouplesTopResponse>;

/* --------------------------------- counters -------------------------------- */

/** Keys of the `couple` counter prefix (#764). */
export const COUPLE_COUNTER_KEYS = ["score", "seconds"] as const;

export const coupleCounter = defineCounterPrefix({
	cap: { burst: 60, perDay: 86_400, perMinute: 60 },
	description:
		"Built-in weddings (#764), added by titan-chat for a married player and flushed with the other hot counters (also at disconnect and map change): `couple:score` +1 for each enemy player the married player kills, `couple:seconds` the seconds both partners were in game on the same server (counted on one partner only). The handler adds them to the couple's `Marriage.score` and `Marriage.seconds`. Ignored for a player with no marriage and on community and dev servers.",
	domain: "players-chat",
	examples: ["couple:score", "couple:seconds"],
	prefix: "couple",
});
