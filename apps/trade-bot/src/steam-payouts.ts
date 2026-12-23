// The Steam side of withdrawals (payouts.ts): the only place in the bot that can
// create a trade offer. It offers exactly the assets of one withdrawal (Refined
// Metal, or the items the player chose), asks for nothing back, and refuses to
// run at all unless PAYOUTS_ENABLED is set.
import { withTimeout } from "./steam-call";
import { type EconItemLike, mapItem } from "./steam-mapping";
import {
	isRefinedItem,
	KEY_APPID,
	KEY_CONTEXTID,
	type OfferItem,
	OfferState,
} from "./validator";

/** An offer made by the bot. */
export interface SentOffer {
	/** When Steam created it (ms). */
	createdAt: number | null;
	id: string;
	itemsToGive: OfferItem[];
	/** Items the offer asks for (a withdrawal asks for none). */
	itemsToReceive: number;
	message: string;
	partner: string;
	state: number;
}

/** What payouts.ts needs from Steam (faked in tests). */
export interface PayoutSteam {
	cancelSentOffer: (offerId: string) => Promise<void>;
	/** Trade hold in days on either side of an offer to this account. */
	escrowDays: (to: {
		steamId: string;
		token: string;
	}) => Promise<{ me: number; them: number }>;
	/** Offers sent since `since` (ms) that carry exactly this message. */
	findSent: (message: string, since: number) => Promise<SentOffer[]>;
	/** Every tradable TF2 item of the bot that is in no open offer. */
	freeItems: () => Promise<OfferItem[]>;
	/** Create and send one offer. "pending" = it waits for a confirmation on the phone. */
	sendItems: (input: {
		assetIds: string[];
		message: string;
		steamId: string;
		token: string;
	}) => Promise<{ offerId: string; status: "pending" | "sent" }>;
	/** Trade status behind an accepted offer; throws while Steam has no data yet. */
	sentExchange: (
		offerId: string
	) => Promise<{ status: number; tradeId: string }>;
	sentOffer: (offerId: string) => Promise<SentOffer>;
}

/** Asset ids of the refined that is held for no other withdrawal. */
export function freeRefined(
	items: OfferItem[],
	reservedAssetIds: Iterable<string>
): string[] {
	const reserved = new Set(reservedAssetIds);
	return items
		.filter((i) => isRefinedItem(i) && !reserved.has(i.assetid))
		.map((i) => i.assetid);
}

type Done<T extends unknown[]> = (err: Error | null, ...values: T) => void;

/** The parts of steam-tradeoffer-manager used here (its types miss some of them). */
export interface PayoutOffer {
	addMyItems: (
		items: { appid: number; assetid: string; contextid: string }[]
	) => number;
	cancel: (cb: Done<[]>) => void;
	created?: Date | null;
	getExchangeDetails: (
		getDetailsIfFailed: boolean,
		cb: Done<[status: number, initTime: Date]>
	) => void;
	getUserDetails: (
		cb: Done<[me: { escrowDays: number }, them: { escrowDays: number }]>
	) => void;
	id?: number | string | null;
	isOurOffer: boolean;
	itemsToGive: EconItemLike[];
	itemsToReceive: EconItemLike[];
	message?: string;
	partner: { getSteamID64: () => string };
	send: (cb: Done<[status: string]>) => void;
	setMessage: (message: string) => void;
	state: number;
	tradeID?: number | string | null;
}

export interface PayoutManager {
	createOffer: (partner: string, token?: string) => PayoutOffer;
	getInventoryContents: (
		appid: number,
		contextid: number,
		tradableOnly: boolean,
		cb: Done<[inventory: EconItemLike[]]>
	) => void;
	getOffer: (id: string, cb: Done<[offer: PayoutOffer]>) => void;
	getOffers: (
		filter: number,
		historicalCutoff: Date,
		cb: Done<[sent: PayoutOffer[], received: PayoutOffer[]]>
	) => void;
	on: (
		event: "receivedOfferChanged" | "sentOfferChanged",
		listener: () => void
	) => unknown;
}

/** EOfferFilter. */
const ACTIVE_ONLY = 1;
const ALL = 3;

/** States in which the items of a sent offer are still promised to somebody. */
export const LIVE_SENT_STATES = new Set<number>([
	OfferState.Active,
	OfferState.CreatedNeedsConfirmation,
	OfferState.InEscrow,
]);

const snapshot = (offer: PayoutOffer): SentOffer => ({
	createdAt: offer.created ? offer.created.getTime() : null,
	id: String(offer.id),
	itemsToGive: offer.itemsToGive.map(mapItem),
	itemsToReceive: offer.itemsToReceive.length,
	message: offer.message ?? "",
	partner: offer.partner.getSteamID64(),
	state: offer.state,
});

export class SteamPayouts implements PayoutSteam {
	private readonly enabled: boolean;
	private readonly isStopped: () => boolean;
	private readonly manager: PayoutManager;

	constructor(options: {
		enabled: boolean;
		isStopped: () => boolean;
		manager: PayoutManager;
	}) {
		this.enabled = options.enabled;
		this.isStopped = options.isStopped;
		this.manager = options.manager;
	}

	/** An offer came to another state: the bot may have more or fewer items. */
	onOfferChange(listener: () => void): void {
		this.manager.on("sentOfferChanged", listener);
		this.manager.on("receivedOfferChanged", listener);
	}

	private sentOffers(filter: number, since: Date): Promise<PayoutOffer[]> {
		return withTimeout<PayoutOffer[]>("getOffers", (resolve, reject) =>
			this.manager.getOffers(filter, since, (err, sent) =>
				err ? reject(err) : resolve(sent)
			)
		);
	}

	private async fetchOurs(offerId: string): Promise<PayoutOffer> {
		const offer = await withTimeout<PayoutOffer>(
			"getOffer",
			(resolve, reject) =>
				this.manager.getOffer(offerId, (err, found) =>
					err ? reject(err) : resolve(found)
				)
		);
		if (!offer.isOurOffer) {
			throw new Error("this offer was not sent by the bot");
		}
		return offer;
	}

	async sentOffer(offerId: string): Promise<SentOffer> {
		return snapshot(await this.fetchOurs(offerId));
	}

	async findSent(message: string, since: number): Promise<SentOffer[]> {
		const sent = await this.sentOffers(ALL, new Date(since));
		return sent.filter((o) => o.message === message).map(snapshot);
	}

	async cancelSentOffer(offerId: string): Promise<void> {
		const offer = await this.fetchOurs(offerId);
		await withTimeout<void>("cancel", (resolve, reject) =>
			offer.cancel((err) => (err ? reject(err) : resolve()))
		);
	}

	async sentExchange(
		offerId: string
	): Promise<{ status: number; tradeId: string }> {
		const offer = await this.fetchOurs(offerId);
		const { tradeID } = offer;
		if (!tradeID) {
			throw new Error("no trade id yet");
		}
		const status = await withTimeout<number>(
			"getExchangeDetails",
			(resolve, reject) =>
				offer.getExchangeDetails(true, (err, value) =>
					err ? reject(err) : resolve(value)
				)
		);
		return { status, tradeId: String(tradeID) };
	}

	escrowDays(to: {
		steamId: string;
		token: string;
	}): Promise<{ me: number; them: number }> {
		const offer = this.manager.createOffer(to.steamId, to.token);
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

	async freeItems(): Promise<OfferItem[]> {
		const [inventory, sent] = await Promise.all([
			withTimeout<EconItemLike[]>("getInventoryContents", (resolve, reject) =>
				this.manager.getInventoryContents(
					KEY_APPID,
					Number(KEY_CONTEXTID),
					true,
					(err, items) => (err ? reject(err) : resolve(items))
				)
			),
			this.sentOffers(ACTIVE_ONLY, new Date()),
		]);
		const promised = new Set(
			sent
				.filter((o) => LIVE_SENT_STATES.has(o.state))
				.flatMap((o) => o.itemsToGive.map((i) => String(i.assetid)))
		);
		return inventory
			.map(mapItem)
			.filter((i) => i.tradable !== false && !promised.has(i.assetid));
	}

	async sendItems(input: {
		assetIds: string[];
		message: string;
		steamId: string;
		token: string;
	}): Promise<{ offerId: string; status: "pending" | "sent" }> {
		// Last line of defence: without the switch no offer is ever created.
		if (!this.enabled) {
			throw new Error("sending items is switched off");
		}
		if (this.isStopped()) {
			throw new Error("the bot is stopping");
		}
		const { assetIds } = input;
		const offer = this.manager.createOffer(input.steamId, input.token);
		const added = offer.addMyItems(
			assetIds.map((assetid) => ({
				appid: KEY_APPID,
				assetid,
				contextid: KEY_CONTEXTID,
			}))
		);
		if (
			assetIds.length === 0 ||
			added !== assetIds.length ||
			offer.itemsToGive.length !== assetIds.length ||
			offer.itemsToReceive.length > 0
		) {
			throw new Error("the offer does not hold exactly the chosen items");
		}
		offer.setMessage(input.message);
		const status = await withTimeout<string>("send", (resolve, reject) =>
			offer.send((err, value) => (err ? reject(err) : resolve(value)))
		);
		return {
			offerId: String(offer.id),
			status: status === "pending" ? "pending" : "sent",
		};
	}
}
