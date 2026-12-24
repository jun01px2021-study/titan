// In-game jackpot refunds (titantf/titan#1254). A stake never waits in a pot
// nobody can win: the plugin refunds a round no second player joined within
// `titan_jackpot_refund_timeout` (default 180 s) and a round whose only entrant
// left, and sweeps every open round of the server after a restart
// (`casino.jackpot.refund`); `casino.mapEnd` refunds the rest at map end and
// the `game-casino-expire` job is the crash backstop. Each refund is logged as
// `[jackpot] refund round=<id> steamid=<id> amount=<cents> coins=<coins> reason=<reason>`;
// a player who was not on the server gets the `casino.jackpot.refunded`
// notice on their next join.
// After changing this file run `bun run game:gen-sp` and `bun run game:gen-docs`.
import { z } from "zod";

import { SteamId64 } from "../common";
import { defineEvent } from "../registry";

/** Plugin-chosen jackpot round key (unique per server). */
export const JackpotRoundId = z
	.string()
	.regex(/^[A-Za-z0-9_-]{6,64}$/, "Invalid roundId");

/** A lone entry is refunded when nobody joins within this (plugin cvar `titan_jackpot_refund_timeout`). */
export const JACKPOT_REFUND_TIMEOUT_SECONDS = 180;
/** Server backstop: `game-casino-expire` refunds an open round with one entrant this old. */
export const JACKPOT_LONE_BACKSTOP_SECONDS = 15 * 60;

/** Why jackpot deposits were refunded (`reason=` of the log line). */
export const JACKPOT_REFUND_REASONS = [
	"timeout",
	"disconnect",
	"map_end",
	"restart",
	"expired",
] as const;
export type JackpotRefundReason = (typeof JACKPOT_REFUND_REASONS)[number];

/** Reasons the plugin sends in `casino.jackpot.refund`. */
export const JACKPOT_PLUGIN_REFUND_REASONS = [
	"timeout",
	"disconnect",
	"restart",
] as const;

/** Notice kind for a refund the player was not on the server to see. */
export const JACKPOT_REFUNDED_NOTICE = "casino.jackpot.refunded";

/** One refunded jackpot entry. */
export const JackpotRefund = z.object({
	/** Credits, for a round from before #1770; else 0. */
	amountCents: z.number().int(),
	/** Lucky Coins given back. */
	coins: z.number().int(),
	/** true: the player is on the server (chat now); false: notice on their next join. */
	notify: z.boolean(),
	reason: z.enum(JACKPOT_REFUND_REASONS),
	roundId: z.string(),
	steamId: SteamId64,
});
export type JackpotRefund = z.infer<typeof JackpotRefund>;

export const JackpotRefundPayload = z
	.object({
		/** timeout: nobody joined in time; disconnect: the only entrant left; restart: every open round. */
		reason: z.enum(JACKPOT_PLUGIN_REFUND_REASONS),
		/** Required for timeout and disconnect. */
		roundId: JackpotRoundId.optional(),
		/** disconnect: the leaver (must be the only entrant). */
		steamId: SteamId64.optional(),
	})
	.superRefine((p, issue) => {
		if (p.reason !== "restart" && !p.roundId) {
			issue.addIssue({
				code: "custom",
				message: "roundId is required",
				path: ["roundId"],
			});
		}
		if (p.reason === "disconnect" && !p.steamId) {
			issue.addIssue({
				code: "custom",
				message: "steamId is required",
				path: ["steamId"],
			});
		}
	});
export type JackpotRefundPayload = z.infer<typeof JackpotRefundPayload>;

export const JackpotRefundResult = z.object({
	reason: z.enum(JACKPOT_PLUGIN_REFUND_REASONS),
	refundedCents: z.number().int(),
	refundedCoins: z.number().int(),
	/** Empty when the round was already drawn or refunded (idempotent). */
	refunds: z.array(JackpotRefund),
});
export type JackpotRefundResult = z.infer<typeof JackpotRefundResult>;

export const casinoJackpotRefund = defineEvent({
	class: "casino",
	description:
		"Refund an open jackpot round in full (#1254). Server-scoped and not immediate (queued through an API outage, it must not expire). timeout: no second player joined within `titan_jackpot_refund_timeout` of the first entry; disconnect: `steamId`, the only entrant, left (credited offline); restart: every open round of this server started before the event. A round with two or more entrants is NOT_REFUNDABLE for timeout and disconnect (it is drawn instead); an unknown round is ROUND_NOT_FOUND. The round moves open → refunded once, so a retry, duplicate or later map end refunds nothing more (empty `refunds`). Players not on the server get a `casino.jackpot.refunded` notice on their next join.",
	domain: "casino",
	emitters: ["titan-casino"],
	limits: { perServerPerMinute: 30 },
	payload: JackpotRefundPayload,
	result: JackpotRefundResult,
	serverScoped: true,
	type: "casino.jackpot.refund",
});
