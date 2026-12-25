// Steam's calls on one trade offer, as promises: read it, accept, decline or
// cancel it, and read the exchange behind it. Accept is the last line of
// defence: it refuses every offer that gives items away.
import type TradeOfferManager from "steam-tradeoffer-manager";

import { withTimeout } from "./steam-call";
import {
	type EconItemLike,
	mapItem,
	snapshotOffer,
	type TradeOffer,
} from "./steam-mapping";
import type { TradeExchange } from "./trade-wait";
import type { OfferSnapshot } from "./validator";

export class SteamOffers {
	private readonly manager: TradeOfferManager;

	constructor(manager: TradeOfferManager) {
		this.manager = manager;
	}

	private fetchOffer(offerId: string): Promise<TradeOffer> {
		return withTimeout<TradeOffer>("getOffer", (resolve, reject) =>
			this.manager.getOffer(offerId, (err, offer) =>
				err ? reject(err) : resolve(offer)
			)
		);
	}

	async getOffer(offerId: string): Promise<OfferSnapshot> {
		return snapshotOffer(await this.fetchOffer(offerId));
	}

	async getEscrowDays(offerId: string): Promise<{ me: number; them: number }> {
		const offer = await this.fetchOffer(offerId);
		return withTimeout("getUserDetails", (resolve, reject) =>
			offer.getUserDetails((err, me, them) =>
				err
					? reject(err)
					: resolve({
							me: Number(me.escrowDays) || 0,
							them: Number(them.escrowDays) || 0,
						})
			)
		);
	}

	async accept(offerId: string): Promise<"accepted" | "pending" | "escrow"> {
		const offer = await this.fetchOffer(offerId);
		// Last line of defence: never accept anything that gives items away.
		if (offer.itemsToGive.length > 0 || offer.isOurOffer) {
			throw new Error("refusing to accept an offer that gives items");
		}
		return withTimeout("accept", (resolve, reject) =>
			offer.accept(false, (err, status) =>
				err ? reject(err) : resolve(status)
			)
		);
	}

	async decline(offerId: string): Promise<void> {
		const offer = await this.fetchOffer(offerId);
		await withTimeout<void>("decline", (resolve, reject) =>
			offer.decline((err) => (err ? reject(err) : resolve()))
		);
	}

	/** Cancel an offer sent from the bot account (compromise response; needs no confirmation). */
	async cancelSentOffer(offerId: string): Promise<void> {
		const offer = await this.fetchOffer(offerId);
		if (!offer.isOurOffer) {
			return;
		}
		await withTimeout<void>("cancel", (resolve, reject) =>
			offer.cancel((err) => (err ? reject(err) : resolve()))
		);
	}

	/** GetTradeStatus of the exchange behind an accepted offer, with the received items' new asset ids. */
	async getExchange(offerId: string): Promise<TradeExchange> {
		const offer = await this.fetchOffer(offerId);
		const tradeId = offer.tradeID;
		if (!tradeId) {
			throw new Error("no trade id yet");
		}
		return withTimeout<TradeExchange>("getExchangeDetails", (resolve, reject) =>
			(
				offer as unknown as {
					getExchangeDetails: (
						getDetailsIfFailed: boolean,
						cb: (
							err: Error | null,
							status: number,
							initTime: Date,
							received: EconItemLike[],
							given: EconItemLike[]
						) => void
					) => void;
				}
			).getExchangeDetails(true, (err, status, _init, received, given) => {
				if (err) {
					reject(err);
					return;
				}
				if (given.length > 0) {
					reject(new Error("exchange shows items given by the bot"));
					return;
				}
				resolve({
					received: received.map((i) =>
						mapItem({ ...i, assetid: i.new_assetid ?? i.assetid })
					),
					status,
					tradeId: String(tradeId),
				});
			})
		);
	}
}
