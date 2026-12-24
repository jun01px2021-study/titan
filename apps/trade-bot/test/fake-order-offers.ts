// Fakes for the offers the bot sends for orders: the server's list of orders
// and the bot's Steam account.
import { BackendError } from "../src/backend";
import type {
	OpenOrderOffer,
	OrderOfferBackend,
	OrderOfferJob,
	PaidOrder,
	SentOfferClaim,
} from "../src/order-offer-backend";
import { OrderOfferSender } from "../src/order-offers";
import type {
	OrderOfferSteam,
	SentOrderOffer,
} from "../src/steam-order-offers";
import { type OfferItem, OfferState } from "../src/validator";
import { CODE, captureLogger, keys, PARTNER } from "./fixtures";

/** A send without an answer is given up after ten of these. */
export const MINUTE = 60_000;

type State = "wanted" | "sending" | "sent" | "closed" | "failed" | "extra";

export interface Row extends OrderOfferJob {
	/** The order closed, ran out or was paid with the code. */
	cancel: boolean;
	claimedAt: string;
	offerIds: string[];
	/** Offer the order is paid with. */
	paidWith: string | null;
	reason: string | null;
	state: State;
	tradeOfferId: string | null;
}

/** Mirrors the server's order-offers.ts: each order is handed out once. */
export class FakeOrderBackend implements OrderOfferBackend {
	readonly rows: Row[] = [];
	readonly calls: string[] = [];
	/** Calls that fail as if the server did not answer. */
	readonly down = new Set<string>();
	/** Set: the server refuses the sent offer with it. */
	refusal: BackendError | null = null;
	/** Runs when the bot asks if the order is still wanted. */
	onReady: (() => void) | null = null;
	now = () => Date.now();

	add(over: Partial<Row> = {}): Row {
		const n = this.rows.length + 1;
		const row: Row = {
			cancel: false,
			claimedAt: new Date(this.now()).toISOString(),
			count: 2,
			expiresAt: new Date(this.now() + 1_800_000).toISOString(),
			give: "keys",
			message: `titan.tf order ${CODE}${n}`,
			offerIds: [],
			orderId: `order${n}`,
			paidWith: null,
			reason: null,
			since: new Date(this.now()).toISOString(),
			state: "wanted",
			steamId: PARTNER,
			token: "tok_1234",
			tradeOfferId: null,
			...over,
		};
		this.rows.push(row);
		return row;
	}

	private async call(name: string): Promise<void> {
		await Promise.resolve();
		this.calls.push(name);
		if (this.down.has(name) || this.down.has("all")) {
			throw new BackendError(503, "DOWN", "no answer");
		}
	}

	private find(orderId: string): Row {
		const row = this.rows.find((r) => r.orderId === orderId);
		if (!row) {
			throw new BackendError(404, "ORDER_NOT_FOUND", "no");
		}
		return row;
	}

	async claimOrderOffer(): Promise<OrderOfferJob | null> {
		await this.call("claim");
		const row = this.rows.find((r) => r.state === "wanted" && !r.cancel);
		if (!row) {
			return null;
		}
		row.state = "sending";
		row.claimedAt = new Date(this.now()).toISOString();
		return { ...row };
	}

	async openOrderOffers(): Promise<OpenOrderOffer[]> {
		await this.call("open");
		return this.rows.flatMap((row) =>
			row.state === "sending" || row.state === "sent"
				? [{ ...row, state: row.state }]
				: []
		);
	}

	async orderOfferReady(orderId: string): Promise<boolean> {
		await this.call("ready");
		this.onReady?.();
		const row = this.find(orderId);
		if (row.state !== "sending" || row.cancel) {
			return false;
		}
		row.claimedAt = new Date(this.now()).toISOString();
		return true;
	}

	async orderOfferKnown(tradeOfferId: string): Promise<string | null> {
		await this.call("known");
		return (
			this.rows.find((r) => r.offerIds.includes(tradeOfferId))?.orderId ?? null
		);
	}

	async orderOfferMatch(input: {
		code: string;
		partner: string;
	}): Promise<string | null> {
		await this.call("match");
		const row = this.rows.find(
			(r) => r.steamId === input.partner && r.message.includes(input.code)
		);
		return row?.orderId ?? null;
	}

	async orderOfferSent(input: {
		orderId: string;
		tradeOfferId: string;
	}): Promise<boolean> {
		await this.call("sent");
		if (this.refusal) {
			throw this.refusal;
		}
		const row = this.find(input.orderId);
		if (!row.offerIds.includes(input.tradeOfferId)) {
			row.offerIds.push(input.tradeOfferId);
			if (row.state !== "sent" && row.state !== "extra") {
				row.state = "sent";
				row.tradeOfferId = input.tradeOfferId;
			}
		}
		return row.tradeOfferId === input.tradeOfferId;
	}

	async orderOfferAccepted(input: {
		orderId: string;
		tradeOfferId: string;
	}): Promise<SentOfferClaim> {
		await this.call("accepted");
		const row = this.find(input.orderId);
		if (!row.offerIds.includes(input.tradeOfferId)) {
			throw new BackendError(404, "OFFER_NOT_FOUND", "no");
		}
		if (row.paidWith && row.paidWith !== input.tradeOfferId) {
			row.state = "extra";
			return "extra";
		}
		row.paidWith = input.tradeOfferId;
		row.tradeOfferId = input.tradeOfferId;
		row.state = "closed";
		return "claimed";
	}

	async releaseOrderOffer(input: {
		orderId: string;
		reason: string;
		tradeOfferId?: string;
	}): Promise<void> {
		await this.call("release");
		const row = this.find(input.orderId);
		const { reason, tradeOfferId } = input;
		if (tradeOfferId ? row.tradeOfferId === tradeOfferId : !row.tradeOfferId) {
			row.state = tradeOfferId ? "closed" : "failed";
			row.reason = reason;
		}
	}
}

export class FakeOrderSteam implements OrderOfferSteam {
	/** What the player owns. */
	pack: OfferItem[] = keys(5);
	packError: Error | null = null;
	hold = { me: 0, them: 0 };
	readonly offers = new Map<string, SentOrderOffer>();
	readonly asked: Parameters<OrderOfferSteam["askForItems"]>[0][] = [];
	/** "lost": the offer exists, but the answer never came. "failed": it does not. */
	sendMode: "failed" | "lost" | "ok" = "ok";
	sendError: Error = new Error("send timed out");
	/** Set: Steam cancels nothing. */
	cancelError: Error | null = null;
	/** Set: Steam does not list the sent offers. */
	listError: Error | null = null;
	/** Changes what Steam makes of the next offers. */
	shape: Partial<SentOrderOffer> = {};

	put(over: Partial<SentOrderOffer> = {}): SentOrderOffer {
		const offer: SentOrderOffer = {
			id: String(9_000_000_001 + this.offers.size),
			itemsToGive: [],
			itemsToReceive: this.pack.slice(0, 2),
			message: "",
			partner: PARTNER,
			state: OfferState.Active,
			...over,
		};
		this.offers.set(offer.id, offer);
		return offer;
	}

	async askForItems(input: Parameters<OrderOfferSteam["askForItems"]>[0]) {
		await Promise.resolve();
		this.asked.push(input);
		if (this.sendMode === "failed") {
			throw this.sendError;
		}
		const { id } = this.put({
			itemsToReceive: this.pack.filter((i) =>
				input.assetIds.includes(i.assetid)
			),
			message: input.message,
			partner: input.steamId,
			...this.shape,
		});
		if (this.sendMode === "lost") {
			throw this.sendError;
		}
		return { offerId: id, status: "sent" as const };
	}

	async cancelSentOffer(offerId: string) {
		if (this.cancelError) {
			throw this.cancelError;
		}
		const offer = await this.sentOffer(offerId);
		if (offer.state === OfferState.Accepted) {
			throw new Error("Offer is not active, so it may not be cancelled");
		}
		this.offers.set(offerId, { ...offer, state: OfferState.Canceled });
	}

	holdDays() {
		return Promise.resolve(this.hold);
	}

	playerItems() {
		return this.packError
			? Promise.reject(this.packError)
			: Promise.resolve(this.pack);
	}

	async sentOffer(offerId: string) {
		await Promise.resolve();
		const offer = this.offers.get(offerId);
		if (!offer) {
			throw new Error("NoMatch");
		}
		return offer;
	}

	sentSince() {
		return this.listError
			? Promise.reject(this.listError)
			: Promise.resolve([...this.offers.values()]);
	}

	/** The player, or Steam, changes the state of an offer. */
	set(offerId: string | null, state: number): void {
		const offer = this.offers.get(offerId ?? "");
		if (!offer) {
			throw new Error("no such offer");
		}
		this.offers.set(offer.id, { ...offer, state });
	}
}

/** A bot with these fakes. */
export function setup() {
	const backend = new FakeOrderBackend();
	const steam = new FakeOrderSteam();
	const { logger } = captureLogger();
	const alerts: string[] = [];
	const paid: PaidOrder[] = [];
	const clock = { now: Date.now(), paused: false };
	backend.now = () => clock.now;
	/** A new sender knows nothing of the last one: the bot after a restart. */
	const start = (enabled = true) =>
		new OrderOfferSender({
			alert: (event) => alerts.push(event),
			backend,
			enabled,
			logger,
			now: () => clock.now,
			onAccepted: (order) => paid.push(order),
			paused: () => clock.paused,
			retryBaseMs: 1,
			sleep: () => Promise.resolve(),
			steam,
		});
	const open = () =>
		[...steam.offers.values()].filter((o) => o.state === OfferState.Active);
	return { alerts, backend, clock, open, paid, sender: start(), start, steam };
}
