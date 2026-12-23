// The Steam side of the offers for orders (order-offers.ts). These offers only
// ask for items: the types here have no way to put an item of the bot into an
// offer, and an offer that would give one is never sent. It refuses to run at
// all unless ORDER_OFFERS_ENABLED is set.
import { withTimeout } from "./steam-call";
import { type EconItemLike, mapItem } from "./steam-mapping";
import { KEY_APPID, KEY_CONTEXTID, type OfferItem } from "./validator";

/** An offer made by the bot, with both sides. */
export interface SentOrderOffer {
	id: string;
	itemsToGive: OfferItem[];
	itemsToReceive: OfferItem[];
	message: string;
	partner: string;
	state: number;
}

interface Player {
	steamId: string;
	token: string;
}

/** What order-offers.ts needs from Steam (faked in tests). */
export interface OrderOfferSteam {
	/** Create and send one offer that asks for these items. "pending" = it waits for a confirmation on the phone. */
	askForItems: (
		input: Player & { assetIds: string[]; message: string }
	) => Promise<{ offerId: string; status: "pending" | "sent" }>;
	cancelSentOffer: (offerId: string) => Promise<void>;
	/** Trade hold in days on either side of an offer to this account. */
	holdDays: (to: Player) => Promise<{ me: number; them: number }>;
	/** Every tradable TF2 item of the player. Throws PrivateBackpackError. */
	playerItems: (from: Player) => Promise<OfferItem[]>;
	sentOffer: (offerId: string) => Promise<SentOrderOffer>;
	/** Every offer the bot sent that is open or changed since then (ms). */
	sentSince: (since: number) => Promise<SentOrderOffer[]>;
}

/** Refused before anything went to Steam: there is no offer for sure. */
export class NotSentError extends Error {
	override readonly name = "NotSentError";
}

export class PrivateBackpackError extends Error {
	constructor(options: { cause?: unknown } = {}) {
		super("the player's TF2 inventory is private", options);
		this.name = "PrivateBackpackError";
	}
}

type Done<T extends unknown[]> = (err: Error | null, ...values: T) => void;

/** The parts of steam-tradeoffer-manager used here. No `addMyItem` on purpose. */
export interface AskingOffer {
	addTheirItems: (
		items: { appid: number; assetid: string; contextid: string }[]
	) => number;
	cancel: (cb: Done<[]>) => void;
	getPartnerInventoryContents: (
		appid: number,
		contextid: number,
		cb: Done<[inventory: EconItemLike[]]>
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
}

export interface AskingManager {
	createOffer: (partner: string, token?: string) => AskingOffer;
	getOffer: (id: string, cb: Done<[offer: AskingOffer]>) => void;
	getOffers: (
		filter: number,
		historicalCutoff: Date,
		cb: Done<[sent: AskingOffer[], received: AskingOffer[]]>
	) => void;
}

/** EOfferFilter: open ones, and closed ones after the cutoff. */
const ALL = 3;
/** Steam's EResult for "you may not look at this inventory". */
const ACCESS_DENIED = 15;
const PRIVATE = /profile is private|inventory is private/i;

const isPrivate = (error: Error): boolean =>
	PRIVATE.test(error.message) ||
	Number((error as { eresult?: number | string }).eresult) === ACCESS_DENIED;

const snapshot = (offer: AskingOffer): SentOrderOffer => ({
	id: String(offer.id),
	itemsToGive: offer.itemsToGive.map(mapItem),
	itemsToReceive: offer.itemsToReceive.map(mapItem),
	message: offer.message ?? "",
	partner: offer.partner.getSteamID64(),
	state: offer.state,
});

export class SteamOrderOffers implements OrderOfferSteam {
	private readonly enabled: boolean;
	private readonly isStopped: () => boolean;
	private readonly manager: AskingManager;

	constructor(options: {
		enabled: boolean;
		isStopped: () => boolean;
		manager: AskingManager;
	}) {
		this.enabled = options.enabled;
		this.isStopped = options.isStopped;
		this.manager = options.manager;
	}

	private async fetchOurs(offerId: string): Promise<AskingOffer> {
		const offer = await withTimeout<AskingOffer>(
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

	async sentOffer(offerId: string): Promise<SentOrderOffer> {
		return snapshot(await this.fetchOurs(offerId));
	}

	async sentSince(since: number): Promise<SentOrderOffer[]> {
		const offers = await withTimeout<AskingOffer[]>(
			"getOffers",
			(resolve, reject) =>
				this.manager.getOffers(ALL, new Date(since), (err, sent) =>
					err ? reject(err) : resolve(sent)
				)
		);
		return offers.map(snapshot);
	}

	async cancelSentOffer(offerId: string): Promise<void> {
		const offer = await this.fetchOurs(offerId);
		await withTimeout<void>("cancel", (resolve, reject) =>
			offer.cancel((err) => (err ? reject(err) : resolve()))
		);
	}

	holdDays(to: Player): Promise<{ me: number; them: number }> {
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

	async playerItems(from: Player): Promise<OfferItem[]> {
		const offer = this.manager.createOffer(from.steamId, from.token);
		const items = await withTimeout<EconItemLike[]>(
			"getPartnerInventoryContents",
			(resolve, reject) =>
				offer.getPartnerInventoryContents(
					KEY_APPID,
					Number(KEY_CONTEXTID),
					(err, inventory) => {
						if (err) {
							reject(
								isPrivate(err) ? new PrivateBackpackError({ cause: err }) : err
							);
							return;
						}
						resolve(inventory);
					}
				)
		);
		return items.map(mapItem);
	}

	async askForItems(
		input: Player & { assetIds: string[]; message: string }
	): Promise<{ offerId: string; status: "pending" | "sent" }> {
		// Last line of defence: without the switch no offer is ever created.
		if (!this.enabled) {
			throw new NotSentError("sending offers for orders is switched off");
		}
		if (this.isStopped()) {
			throw new NotSentError("the bot is stopping");
		}
		const { assetIds } = input;
		const offer = this.manager.createOffer(input.steamId, input.token);
		const added = offer.addTheirItems(
			assetIds.map((assetid) => ({
				appid: KEY_APPID,
				assetid,
				contextid: KEY_CONTEXTID,
			}))
		);
		const asked = new Set(offer.itemsToReceive.map((i) => String(i.assetid)));
		if (
			assetIds.length === 0 ||
			added !== assetIds.length ||
			offer.itemsToReceive.length !== assetIds.length ||
			!assetIds.every((id) => asked.has(id)) ||
			offer.itemsToGive.length > 0 ||
			offer.partner.getSteamID64() !== input.steamId
		) {
			throw new NotSentError(
				"the offer does not ask for exactly the chosen items"
			);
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
