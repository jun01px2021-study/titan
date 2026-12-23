// Tells the backend which items the bot can send right now, so that players
// choose from what is really there (item withdrawals). Always the full list. When
// Steam does not answer nothing is reported: the backend takes no new orders once
// the last report is too old, while an empty list would say that the bot is empty.
import type { Logger } from "pino";

import { BackendError } from "./backend";
import type { PayoutItem, StockBackend } from "./payout-backend";
import type { PayoutSteam } from "./steam-payouts";

/** The most items the backend takes in one report. */
export const MAX_STOCK_ITEMS = 5000;
/** The backend wants a report every 2 minutes and gives up after 5. */
export const STOCK_INTERVAL_MS = 90_000;
/** Several offers often change at once: one report for all of them. */
const SETTLE_MS = 5000;

export interface StockReporterOptions {
	backend: StockBackend;
	/** Off while the bot may not send: then it has nothing to offer either. */
	enabled: boolean;
	logger: Logger;
	settleMs?: number;
	steam: Pick<PayoutSteam, "freeItems">;
}

export class StockReporter {
	private readonly options: StockReporterOptions;
	private readonly log: Logger;
	/** Something changed while a report was under way: its list may be old. */
	private again = false;
	private running: Promise<void> | null = null;
	private settle: ReturnType<typeof setTimeout> | null = null;
	private stopped = false;

	constructor(options: StockReporterOptions) {
		this.options = options;
		this.log = options.logger;
	}

	/** An offer changed (or the bot came online): report soon. */
	changed(): void {
		if (this.isOff() || this.settle) {
			return;
		}
		this.settle = setTimeout(() => {
			this.settle = null;
			if (this.running) {
				this.again = true;
			} else {
				this.report();
			}
		}, this.options.settleMs ?? SETTLE_MS);
	}

	/** Read the items and report them. One at a time; never throws. */
	report(): Promise<void> {
		if (this.isOff()) {
			return Promise.resolve();
		}
		this.running ??= this.run().finally(() => {
			this.running = null;
			const again = this.takeAgain();
			if (again) {
				this.report();
			}
		});
		return this.running;
	}

	stop(): void {
		this.stopped = true;
		if (this.settle) {
			clearTimeout(this.settle);
			this.settle = null;
		}
	}

	/** Read through methods: these flags change while a report is under way. */
	private isOff(): boolean {
		return this.options.enabled ? this.stopped : true;
	}

	private takeAgain(): boolean {
		const { again } = this;
		this.again = false;
		return again;
	}

	private async run(): Promise<void> {
		let items: PayoutItem[];
		try {
			items = await this.read();
		} catch (error) {
			this.log.warn({ err: error }, "stock not read: nothing reported");
			return;
		}
		if (this.isOff()) {
			return;
		}
		try {
			await this.options.backend.reportStock(items);
			this.log.debug({ items: items.length }, "stock reported");
		} catch (error) {
			if (error instanceof BackendError && error.status === 404) {
				this.log.debug("the server takes no stock reports yet");
				return;
			}
			// The next report has the full list again.
			this.log.warn({ err: error }, "stock not reported");
		}
	}

	private async read(): Promise<PayoutItem[]> {
		const free = await this.options.steam.freeItems();
		// Without a name nobody can check later that it is still the same item.
		const items = free.flatMap((i) =>
			i.market_hash_name
				? [{ assetId: i.assetid, name: i.market_hash_name }]
				: []
		);
		if (free.length > 0 && items.length === 0) {
			throw new Error("Steam sent no item names");
		}
		if (items.length > MAX_STOCK_ITEMS) {
			this.log.warn(
				{ items: items.length },
				"more stock than one report holds"
			);
		}
		return items.slice(0, MAX_STOCK_ITEMS);
	}
}
