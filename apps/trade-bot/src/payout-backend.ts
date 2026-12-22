// What withdrawals need from the backend (faked in tests, served by ./backend).

/** One approved gem withdrawal: this much Refined Metal, to this account. */
export interface PayoutOrder {
	/** Text of the offer; also how it is found again after a crash. */
	message: string;
	orderId: string;
	refined: number;
	/** When the player ordered it: no offer for it can be older. */
	since: string;
	steamId: string;
	/** Access token of the player's trade link (empty for an open payout). */
	token: string;
}

export interface OpenPayout extends PayoutOrder {
	/** The player was told that the offer waits for them. */
	active: boolean;
	claimedAt: string | null;
	state: "sending" | "sent";
	tradeOfferId: string | null;
}

/** An offer that pays no withdrawal and must not stay open. */
export interface LeftoverOffer
	extends Pick<PayoutOrder, "message" | "orderId" | "refined" | "steamId"> {
	tradeOfferId: string;
}

/** Withdrawals the bot sends (nothing is handed out while the server's switch is off). */
export interface PayoutBackend {
	claimPayout: () => Promise<PayoutOrder | null>;
	leftoverOffers: () => Promise<LeftoverOffer[]>;
	openPayouts: () => Promise<OpenPayout[]>;
	payoutActive: (input: {
		orderId: string;
		tradeOfferId: string;
	}) => Promise<void>;
	/** Asked right before the offer is made: false = do not send. */
	payoutReady: (input: { orderId: string }) => Promise<boolean>;
	payoutSent: (input: {
		assetIds: string[];
		orderId: string;
		tradeOfferId: string;
	}) => Promise<void>;
	/** `offerIds`: offers that exist for it but do not pay it. */
	releasePayout: (input: {
		offerIds?: string[];
		orderId: string;
		reason: string;
	}) => Promise<void>;
	settlePayout: (
		input: { orderId: string; tradeOfferId: string } & (
			| { result: "delivered"; tradeId: string; tradeStatus: number }
			| { reason: string; result: "failed" }
		)
	) => Promise<void>;
}
