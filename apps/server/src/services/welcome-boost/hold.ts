// The first days of a new account that gets the starting credits (#1716): its
// credits can be spent, but not sent or traded away, so a second account
// cannot feed a main one. Paths ask it with the side that gives credits; what
// a player receives, and buying from our own shop, is never held.
import { DomainError } from "@hype/contracts/errors";
import { type mongoose, WelcomeBoostModel } from "@hype/db";

import type { BanParty } from "../core/bans";
import { untilText } from "./give";

type Session = mongoose.ClientSession;

/** The caller's own account is too new. */
export const NEW_ACCOUNT_HOLD = "NEW_ACCOUNT_HOLD";
/** The other account of the move is. */
export const PARTNER_NEW_ACCOUNT_HOLD = "PARTNER_NEW_ACCOUNT_HOLD";

export const holdText = (until: Date): string =>
	`New accounts can spend credits but not send or trade them until ${untilText(until)}.`;

/** Until when each of `parties` cannot give credits away, null when they can. */
export async function creditsHeldUntil(
	parties: readonly BanParty[],
	now: Date,
	session?: Session | null
): Promise<(Date | null)[]> {
	if (parties.length === 0) {
		return [];
	}
	const rows = await WelcomeBoostModel.find(
		{
			endsAt: { $gt: now },
			kind: "new",
			startCents: { $gt: 0 },
			userId: { $in: parties.map((p) => p.userId) },
		},
		{ endsAt: 1, userId: 1 },
		session ? { session } : {}
	).lean<{ endsAt: Date; userId: mongoose.Types.ObjectId }[]>();
	const until = new Map(rows.map((r) => [String(r.userId), r.endsAt]));
	return parties.map((p) => until.get(String(p.userId)) ?? null);
}

/**
 * Refuse a move in which one of `givers` gives credits away too early: `403`
 * with the date for the caller, `409` without it for anyone else.
 */
export async function assertMaySendCredits(
	actor: BanParty,
	givers: readonly BanParty[],
	now = new Date(),
	session?: Session | null
): Promise<void> {
	const held = await creditsHeldUntil(givers, now, session);
	for (const [i, until] of held.entries()) {
		if (!until) {
			continue;
		}
		if (String(givers[i]?.userId) === String(actor.userId)) {
			throw new DomainError(403, NEW_ACCOUNT_HOLD, holdText(until));
		}
		throw new DomainError(
			409,
			PARTNER_NEW_ACCOUNT_HOLD,
			"The other player's account is new and cannot send credits yet."
		);
	}
}
