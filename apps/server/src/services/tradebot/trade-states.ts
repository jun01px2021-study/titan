// Every Steam trade offer state and trade status the bot can meet, and what
// each one means for the player's credit (#1253). Numbers: ETradeOfferState
// (IEconService GetTradeOffer) and ETradeStatus (GetTradeStatus) of the Steam
// Web API, as steam-tradeoffer-manager lists them. Mirrored in
// apps/trade-bot/src/validator.ts. Pure: unit-tested in trade-cases.test.ts.
//
//   Credit goes out only for Accepted (3) with a Complete (3) exchange whose
//   items are in the bot's backpack. Active, InEscrow, CreatedNeedsConfirmation
//   and every other state wait or fail; a paid trade that Steam later reports
//   as rolled back, InvalidItems, Countered or Canceled is clawed back.

/** ETradeOfferState. */
export const OFFER_STATE = {
	Accepted: 3,
	Active: 2,
	Canceled: 6,
	CanceledBySecondFactor: 10,
	Countered: 4,
	CreatedNeedsConfirmation: 9,
	Declined: 7,
	Expired: 5,
	InEscrow: 11,
	Invalid: 1,
	InvalidItems: 8,
} as const;

/** ETradeStatus of the exchange behind an accepted offer. */
export const TRADE_STATUS = {
	Committed: 2,
	Complete: 3,
	EscrowRollback: 11,
	Failed: 4,
	FullSupportRollback: 6,
	InEscrow: 10,
	Init: 0,
	PartialSupportRollback: 5,
	PreCommitted: 1,
	RollbackAbandoned: 9,
	RollbackFailed: 8,
	SupportRollback_Selective: 7,
} as const;

const nameIn =
	(table: Record<string, number>) =>
	(value: number | undefined): string =>
		value === undefined
			? "unknown"
			: (Object.entries(table).find(([, v]) => v === value)?.[0] ??
				String(value));
export const offerStateName = nameIn(OFFER_STATE);
export const tradeStatusName = nameIn(TRADE_STATUS);

/** Exchange statuses where the items went back (failed commit, Steam Support, escrow). */
export const ROLLBACK_STATUSES = new Set<number>([
	TRADE_STATUS.Failed,
	TRADE_STATUS.PartialSupportRollback,
	TRADE_STATUS.FullSupportRollback,
	TRADE_STATUS.SupportRollback_Selective,
	TRADE_STATUS.RollbackFailed,
	TRADE_STATUS.RollbackAbandoned,
	TRADE_STATUS.EscrowRollback,
]);

/**
 * Offer states that, reported for an offer that was already Accepted and
 * paid, mean Steam took the items back (Trade Protection reversal, the
 * items vanished, or the offer was replaced): the credit is clawed back.
 */
export const REVERSED_OFFER_STATES = new Set<number>([
	OFFER_STATE.InvalidItems,
	OFFER_STATE.Countered,
	OFFER_STATE.Canceled,
]);

export interface SteamTradeState {
	/** ETradeOfferState, when known. */
	offerState?: number | undefined;
	/** ETradeStatus of the exchange, when known. */
	tradeStatus?: number | undefined;
}

/** The one case that pays: Accepted offer, Complete exchange. */
export const creditAllowed = (s: SteamTradeState): boolean =>
	s.offerState === OFFER_STATE.Accepted &&
	s.tradeStatus === TRADE_STATUS.Complete;

/**
 * Why a PAID trade must be clawed back, or null when it still stands.
 * Exchange rollbacks win; then the reversal offer states.
 */
export function reversalOf(s: SteamTradeState): string | null {
	if (s.tradeStatus !== undefined && ROLLBACK_STATUSES.has(s.tradeStatus)) {
		return `trade ${tradeStatusName(s.tradeStatus)}`;
	}
	if (s.offerState !== undefined && REVERSED_OFFER_STATES.has(s.offerState)) {
		return `offer ${offerStateName(s.offerState)} after accept`;
	}
	return null;
}

/** What a state means for credit: pay, keep waiting, never pay, or (after payment) take back. */
export type CreditRule = "grant" | "wait" | "never";

/**
 * Each offer state: the credit rule and the reason code of the player
 * message (messages.ts). The bot reports the same codes when an accepted or
 * held offer ends in a failed state (apps/trade-bot/src/trade-wait.ts).
 */
export const OFFER_STATE_RULES: Record<
	number,
	{ code: string; credit: CreditRule }
> = {
	[OFFER_STATE.Invalid]: { code: "STEAM_INVALID", credit: "never" },
	[OFFER_STATE.Active]: { code: "OFFER_ACTIVE", credit: "wait" },
	[OFFER_STATE.Accepted]: { code: "OFFER_ACCEPTED", credit: "grant" },
	[OFFER_STATE.Countered]: { code: "STEAM_COUNTERED", credit: "never" },
	[OFFER_STATE.Expired]: { code: "STEAM_EXPIRED", credit: "never" },
	[OFFER_STATE.Canceled]: { code: "STEAM_CANCELED", credit: "never" },
	[OFFER_STATE.Declined]: { code: "STEAM_DECLINED", credit: "never" },
	[OFFER_STATE.InvalidItems]: { code: "STEAM_INVALID_ITEMS", credit: "never" },
	[OFFER_STATE.CreatedNeedsConfirmation]: {
		code: "CONFIRMATION_REQUIRED",
		credit: "wait",
	},
	[OFFER_STATE.CanceledBySecondFactor]: {
		code: "STEAM_CANCELED_GUARD",
		credit: "never",
	},
	[OFFER_STATE.InEscrow]: { code: "IN_ESCROW", credit: "wait" },
};

/** The credit rule of an offer state ("grant" still needs a Complete exchange: creditAllowed). */
export const creditRuleOf = (offerState: number): CreditRule =>
	OFFER_STATE_RULES[offerState]?.credit ?? "never";
