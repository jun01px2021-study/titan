// Pages a person when the bot took a player's items and the order still has no
// credit after five minutes. The bot keeps trying by itself (reconcile); this
// only makes sure a stuck order is not just a warning in the log.
import type { UnfulfilledOrder } from "./backend";

const LATE_CREDIT_MS = 5 * 60_000;
const REPEAT_MS = 60 * 60_000;

interface Watched {
	alarmedAt: number | null;
	orderId: string;
	/** False while a trade hold or staff decide: no alarm then. */
	owed: boolean;
	/** From here the order waits for its credit (ms). */
	since: number;
}

export class LateCredit {
	private readonly alarm: (
		event: string,
		fields: Record<string, unknown>
	) => void;
	private readonly now: () => number;
	private readonly watched = new Map<string, Watched>();

	constructor(options: {
		alarm: (event: string, fields: Record<string, unknown>) => void;
		now: () => number;
	}) {
		this.alarm = options.alarm;
		this.now = options.now;
	}

	/** Nothing to pay yet (trade hold, staff review) or already settled: the clock starts again. */
	clear(order: UnfulfilledOrder): void {
		this.watched.set(order.tradeOfferId, {
			alarmedAt: null,
			orderId: order.id,
			owed: false,
			since: this.now(),
		});
	}

	/** Steam holds the trade: no alarm until the next look at the order. */
	pause(tradeOfferId: string): void {
		const entry = this.watched.get(tradeOfferId);
		if (entry) {
			entry.owed = false;
		}
	}

	/** Paid or released: nobody waits for this order any more. */
	forget(tradeOfferId: string): void {
		this.watched.delete(tradeOfferId);
	}

	/** The order still has no credit after this look. */
	check(order: UnfulfilledOrder): void {
		const entry = this.watched.get(order.tradeOfferId) ?? {
			alarmedAt: null,
			orderId: order.id,
			owed: true,
			since: this.startOf(order),
		};
		entry.owed = true;
		this.watched.set(order.tradeOfferId, entry);
		this.alarmIfLate(order.tradeOfferId, entry);
	}

	/** Between two looks at the orders, so the alarm does not wait for the next one. */
	tick(): void {
		for (const [tradeOfferId, entry] of this.watched) {
			if (entry.owed) {
				this.alarmIfLate(tradeOfferId, entry);
			}
		}
	}

	private alarmIfLate(tradeOfferId: string, entry: Watched): void {
		const now = this.now();
		const repeated =
			entry.alarmedAt !== null && now - entry.alarmedAt < REPEAT_MS;
		if (now - entry.since < LATE_CREDIT_MS || repeated) {
			return;
		}
		entry.alarmedAt = now;
		this.alarm("offer.credit_late", {
			minutes: Math.floor((now - entry.since) / 60_000),
			orderId: entry.orderId,
			tradeOfferId,
		});
	}

	/** Forget every offer that is no longer on the backend's list. */
	keepOnly(orders: UnfulfilledOrder[]): void {
		const open = new Set(orders.map((o) => o.tradeOfferId));
		for (const id of this.watched.keys()) {
			if (!open.has(id)) {
				this.watched.delete(id);
			}
		}
	}

	/** A held order was claimed long before staff accepted it, so its own time does not count. */
	private startOf(order: UnfulfilledOrder): number {
		const accepted =
			order.status === "accepted"
				? Date.parse(order.acceptedAt ?? "")
				: Number.NaN;
		return Number.isNaN(accepted) ? this.now() : accepted;
	}
}
