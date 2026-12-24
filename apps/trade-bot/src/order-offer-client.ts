// The backend's side of the offers for orders: /api/tradebot/bot/order-offers/*
// and the look-up of an order by its code, over the signed requests of ./backend.
import type {
	OpenOrderOffer,
	OrderOfferBackend,
	OrderOfferJob,
	SentOfferClaim,
} from "./order-offer-backend";

type SignedRequest = <T>(
	method: "GET" | "POST",
	path: string,
	payload?: unknown
) => Promise<T>;

const at = (id: string, action: string): string =>
	`/order-offers/${encodeURIComponent(id)}/${action}`;

export class OrderOfferClient implements OrderOfferBackend {
	private readonly request: SignedRequest;

	constructor(request: SignedRequest) {
		this.request = request;
	}

	async openOrderOffers(): Promise<OpenOrderOffer[]> {
		const res = await this.request<{ offers: OpenOrderOffer[] }>(
			"GET",
			"/order-offers/open"
		);
		return res.offers;
	}

	async orderOfferKnown(tradeOfferId: string): Promise<string | null> {
		const res = await this.request<{ orderId: string | null }>(
			"GET",
			`/order-offers/known/${encodeURIComponent(tradeOfferId)}`
		);
		return res.orderId;
	}

	async orderOfferMatch({
		code,
		partner,
	}: Parameters<OrderOfferBackend["orderOfferMatch"]>[0]): Promise<
		string | null
	> {
		const qs = new URLSearchParams({ code, partner }).toString();
		const res = await this.request<
			{ ok: true; order: { id: string } } | { ok: false; orderId?: string }
		>("GET", `/orders/match?${qs}`);
		return res.ok ? res.order.id : (res.orderId ?? null);
	}

	async claimOrderOffer(): Promise<OrderOfferJob | null> {
		const res = await this.request<{ offer: OrderOfferJob | null }>(
			"POST",
			"/order-offers/claim",
			{}
		);
		return res.offer;
	}

	async orderOfferReady(orderId: string): Promise<boolean> {
		const res = await this.request<{ ready: boolean }>(
			"POST",
			at(orderId, "ready"),
			{}
		);
		return res.ready;
	}

	async orderOfferSent({
		orderId,
		tradeOfferId,
	}: Parameters<OrderOfferBackend["orderOfferSent"]>[0]): Promise<boolean> {
		const res = await this.request<{ keep: boolean }>(
			"POST",
			at(orderId, "sent"),
			{ tradeOfferId }
		);
		return res.keep;
	}

	async orderOfferAccepted({
		orderId,
		tradeOfferId,
	}: Parameters<
		OrderOfferBackend["orderOfferAccepted"]
	>[0]): Promise<SentOfferClaim> {
		const res = await this.request<{ result: SentOfferClaim }>(
			"POST",
			at(orderId, "accepted"),
			{ tradeOfferId }
		);
		return res.result;
	}

	async releaseOrderOffer({
		orderId,
		...payload
	}: Parameters<OrderOfferBackend["releaseOrderOffer"]>[0]): Promise<void> {
		await this.request("POST", at(orderId, "release"), payload);
	}
}
