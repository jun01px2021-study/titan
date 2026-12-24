// Accepted offers that no order knows. One way to get there: Steam did not
// answer a send, showed the offer only after the bot had given up on it, and
// the player accepted. The code in its text finds the order, which is then paid
// (or held for staff). Without an order the items pay nothing: staff are told.
import type {
	OrderOfferLedger,
	OrderOfferSenderOptions,
} from "./order-offer-ledger";
import { isAccepted } from "./order-offer-rules";
import type { SentOrderOffer } from "./steam-order-offers";

const LOOK_EVERY_MS = 10 * 60_000;
/** Longer than an offer can wait; a restart tells staff about these again. */
const LOOK_BACK_MS = 24 * 3_600_000;

export class UnknownPayments {
	private readonly options: OrderOfferSenderOptions;
	private readonly ledger: OrderOfferLedger;
	/** Staff know about these. */
	private readonly told = new Set<string>();
	private nextLook = 0;

	constructor(options: OrderOfferSenderOptions, ledger: OrderOfferLedger) {
		this.options = options;
		this.ledger = ledger;
	}

	/** Never throws: an answer that is missing now is asked for at the next look. */
	async look(now: number): Promise<void> {
		// Switched off and no offer out: Steam is asked nothing.
		if (now < this.nextLook || !(this.options.enabled || this.ledger.used)) {
			return;
		}
		this.nextLook = now + LOOK_EVERY_MS;
		try {
			const sent = await this.options.steam.sentSince(now - LOOK_BACK_MS);
			for (const offer of sent) {
				// biome-ignore lint/performance/noAwaitInLoops: rarely more than one
				await this.check(offer);
			}
		} catch (error) {
			this.options.logger.warn({ err: error }, "sent offers not compared");
		}
	}

	private async check(offer: SentOrderOffer): Promise<void> {
		const { id } = offer;
		if (
			!isAccepted(offer.state) ||
			offer.itemsToGive.length > 0 ||
			this.ledger.known.has(id) ||
			this.told.has(id)
		) {
			return;
		}
		const orderId = await this.ledger.withRetry(() =>
			this.options.backend.orderOfferKnown(id)
		);
		if (orderId !== null) {
			this.ledger.known.add(id);
			return;
		}
		if (await this.ledger.adoptLate(offer)) {
			return;
		}
		this.told.add(id);
		this.ledger.alarm("order_offer.unknown_accepted", { tradeOfferId: id });
	}
}
