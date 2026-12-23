// The trade ban check (#1695). A trade ban stops every move of items or
// currency between the player and someone else, and posts on the Trade Outpost;
// playing, chatting, reporting and taking back their own items stay open. The
// site ban (./bans.ts) is a check of its own and always comes first.
//
// Moves between accounts ask it through ../market/transfer-guard.ts; the games
// for items and the Outpost routes call it here.
import { DomainError } from "@hype/contracts/errors";
import { TRADE_BAN_PATH, TRADE_BANNED_CODE } from "@hype/contracts/trade-bans";
import { type mongoose, TradeBanModel } from "@hype/db";

import {
	assertNotBanned,
	type BanParty,
	BanRefusal,
	PARTNER_BANNED,
} from "./bans";

type Session = mongoose.ClientSession;

/** Mongo filter of the trade bans in force at `now`. */
export const activeTradeBanFilter = (now: Date) => ({
	$or: [{ expiresAt: null }, { expiresAt: { $gt: now } }],
	liftedAt: null,
});

/** `403 TRADE_BANNED`, rendered by the global `onError`. */
export class TradeBanRefusal extends DomainError {
	constructor() {
		super(
			403,
			TRADE_BANNED_CODE,
			`You have a trade ban. See why and until when on titan.tf${TRADE_BAN_PATH}.`
		);
		this.name = "TradeBanRefusal";
	}
}

/**
 * Which of `parties` have a trade ban in force. Read inside the caller's
 * transaction when `session` is given, with the server's clock.
 */
export async function tradeBannedAmong(
	parties: BanParty[],
	now: Date,
	session?: Session | null
): Promise<boolean[]> {
	if (parties.length === 0) {
		return [];
	}
	const rows = await TradeBanModel.find(
		{
			...activeTradeBanFilter(now),
			userId: { $in: parties.map((p) => p.userId) },
		},
		{ userId: 1 },
		session ? { session } : {}
	).lean<{ userId: mongoose.Types.ObjectId }[]>();
	const banned = new Set(rows.map((r) => String(r.userId)));
	return parties.map((p) => banned.has(String(p.userId)));
}

/**
 * Refuse a trade while either side has a trade ban: the caller's own is
 * `403 TRADE_BANNED`, anyone else's `409 PARTNER_BANNED`, the same answer as
 * for a site ban, so nobody learns which of the two the other player has.
 */
export async function assertNotTradeBanned(
	actor: BanParty | null,
	others: BanParty[] = [],
	now = new Date(),
	session?: Session | null
): Promise<void> {
	const [own, ...rest] = await tradeBannedAmong(
		actor ? [actor, ...others] : others,
		now,
		session
	);
	if (actor && own) {
		throw new TradeBanRefusal();
	}
	if ((!actor && own) || rest.some(Boolean)) {
		throw new BanRefusal(PARTNER_BANNED);
	}
}

/** Both checks of a move between accounts: the site ban, then the trade ban. */
export async function assertMayTrade(
	actor: BanParty,
	others: BanParty[],
	now: Date,
	session?: Session | null
): Promise<void> {
	await assertNotBanned(actor, others, now, session);
	await assertNotTradeBanned(actor, others, now, session);
}
