// Offer fixtures + fakes (no Steam login anywhere in the tests).
import { Writable } from "node:stream";

import { createLogger } from "../src/logger";
import type { SteamPort, TradeExchange } from "../src/processor";
import {
	KEY_MARKET_HASH_NAME,
	type OfferItem,
	type OfferSnapshot,
	OfferState,
	REFINED_MARKET_HASH_NAME,
	TradeStatus,
} from "../src/validator";

export const PARTNER = "76561198012345678";
export const OTHER = "76561198087654321";
export const CODE = "TITAN-K7Q2-M9XA";

let assetSeq = 10_000_000_000;
export const key = (overrides: Partial<OfferItem> = {}): OfferItem => {
	assetSeq += 1;
	return {
		amount: 1,
		appid: 440,
		assetid: String(assetSeq),
		contextid: "2",
		craftable: true,
		market_hash_name: KEY_MARKET_HASH_NAME,
		marketable: true,
		tradable: true,
		...overrides,
	};
};
export const keys = (n: number) => Array.from({ length: n }, () => key());
/** Steam never lists metal on the market, so it is not marketable. */
export const metal = (overrides: Partial<OfferItem> = {}): OfferItem =>
	key({
		market_hash_name: REFINED_MARKET_HASH_NAME,
		marketable: false,
		...overrides,
	});
export const metals = (n: number) => Array.from({ length: n }, () => metal());

let offerSeq = 6_000_000_000;
export function offer(overrides: Partial<OfferSnapshot> = {}): OfferSnapshot {
	offerSeq += 1;
	return {
		fromRealTimeTrade: false,
		glitched: false,
		id: String(offerSeq),
		isOurOffer: false,
		itemsToGive: [],
		itemsToReceive: keys(2),
		message: `titan.tf order ${CODE}`,
		partner: PARTNER,
		state: OfferState.Active,
		...overrides,
	};
}

/** Captured JSON log lines. */
export function captureLogger(secrets: string[] = []) {
	const lines: Record<string, unknown>[] = [];
	const raw: string[] = [];
	const destination = new Writable({
		write(chunk, _enc, cb) {
			const text = chunk.toString();
			raw.push(text);
			for (const l of text.split("\n").filter(Boolean)) {
				lines.push(JSON.parse(l));
			}
			cb();
		},
	});
	const { logger, scrubber } = createLogger({
		destination,
		level: "debug",
		secrets,
	});
	return { lines, logger, raw, scrubber };
}

/**
 * Fake TradeOfferManager behaviour: offers live in a map, accept/decline
 * change their state like Steam would, and an accepted offer has an
 * exchange (GetTradeStatus) that settles after `exchangeDelayPolls` reads.
 */
/** Where an accepted offer ends up, per accept mode (default Accepted). */
const SETTLED_STATE: Partial<Record<FakeSteam["acceptMode"], number>> = {
	escrow: OfferState.InEscrow,
	"steam-declines": OfferState.InvalidItems,
};

export class FakeSteam implements SteamPort {
	offers = new Map<string, OfferSnapshot>();
	escrow = new Map<string, { me: number; them: number }>();
	calls: { id: string; method: string }[] = [];
	/** accept() result; "error-but-accepted" simulates Steam's flaky accept responses. */
	acceptMode:
		| "accepted"
		| "pending"
		| "error-but-accepted"
		| "escrow"
		| "steam-declines" = "accepted";
	/** Asset ids in the bot's backpack; null = every received item is there. */
	backpack: Set<string> | null = null;
	/** Number of getOffer polls after accept during which the state stays Active. */
	settleDelayPolls = 0;
	/** Final ETradeStatus of exchanges (per offer override in `tradeStatus`). */
	finalTradeStatus: number = TradeStatus.Complete;
	tradeStatus = new Map<string, number>();
	/** getExchange calls that fail ("no trade id") before the exchange shows up. */
	exchangeErrors = 0;
	/** getExchange reads that return Init/Committed before the final status. */
	exchangeDelayPolls = 0;
	/** Override the received items (new ids) of an exchange. */
	received = new Map<string, OfferItem[]>();
	private readonly pendingSettle = new Map<string, number>();
	private readonly exchangeReads = new Map<string, number>();

	add(o: OfferSnapshot): OfferSnapshot {
		this.offers.set(o.id, structuredClone(o));
		return o;
	}

	callsOf(method: string) {
		return this.calls.filter((c) => c.method === method);
	}

	private get(id: string): OfferSnapshot {
		const o = this.offers.get(id);
		if (!o) {
			throw new Error(`no offer ${id}`);
		}
		return o;
	}

	getOffer(id: string): Promise<OfferSnapshot> {
		this.calls.push({ id, method: "getOffer" });
		const o = this.get(id);
		const left = this.pendingSettle.get(id);
		if (left !== undefined) {
			if (left <= 0) {
				o.state = SETTLED_STATE[this.acceptMode] ?? OfferState.Accepted;
				this.pendingSettle.delete(id);
			} else {
				this.pendingSettle.set(id, left - 1);
			}
		}
		return Promise.resolve(structuredClone(o));
	}

	getExchange(id: string): Promise<TradeExchange> {
		this.calls.push({ id, method: "getExchange" });
		const o = this.get(id);
		// Steam keeps the exchange of a trade that happened, even when the
		// offer turns InvalidItems/Canceled later (a reversal, #1253).
		if (o.state !== OfferState.Accepted && !this.exchangeReads.has(id)) {
			return Promise.reject(new Error("no trade id yet"));
		}
		if (this.exchangeErrors > 0) {
			this.exchangeErrors -= 1;
			return Promise.reject(new Error("Data temporarily unavailable"));
		}
		const reads = (this.exchangeReads.get(id) ?? 0) + 1;
		this.exchangeReads.set(id, reads);
		const status =
			reads <= this.exchangeDelayPolls
				? TradeStatus.Init
				: (this.tradeStatus.get(id) ?? this.finalTradeStatus);
		return Promise.resolve({
			received:
				this.received.get(id) ??
				o.itemsToReceive.map((i) => ({ ...i, assetid: `9${i.assetid}` })),
			status,
			tradeId: `7${id}`,
		});
	}

	getEscrowDays(id: string) {
		this.calls.push({ id, method: "getEscrowDays" });
		return Promise.resolve(this.escrow.get(id) ?? { me: 0, them: 0 });
	}

	accept(id: string): Promise<"accepted" | "pending" | "escrow"> {
		this.calls.push({ id, method: "accept" });
		const o = this.get(id);
		if (o.itemsToGive.length) {
			return Promise.reject(new Error("would give items"));
		}
		if (this.acceptMode === "pending") {
			return Promise.resolve("pending");
		}
		this.pendingSettle.set(id, this.settleDelayPolls);
		if (this.acceptMode === "escrow") {
			return Promise.resolve("escrow");
		}
		if (this.acceptMode === "error-but-accepted") {
			return Promise.reject(
				new Error("There was an error accepting this trade offer")
			);
		}
		return Promise.resolve("accepted");
	}

	hasAssets(assetIds: string[]): Promise<boolean> {
		this.calls.push({ id: assetIds.join(","), method: "hasAssets" });
		const { backpack } = this;
		return Promise.resolve(
			backpack === null || assetIds.every((id) => backpack.has(id))
		);
	}

	/** Staff accept a held offer on Steam (outside the bot). */
	staffAccept(id: string): void {
		this.get(id).state = OfferState.Accepted;
	}

	decline(id: string) {
		this.calls.push({ id, method: "decline" });
		this.get(id).state = OfferState.Declined;
		return Promise.resolve();
	}
}
