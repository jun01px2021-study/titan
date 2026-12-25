// The poll loop of steam-tradeoffer-manager: its saved state (poll-data.json in
// DATA_DIR), its health numbers and slower polls while Steam fails, and the
// offers it finds. An offer sent from the bot's account is reported as well.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import type { Logger } from "pino";
import type TradeOfferManager from "steam-tradeoffer-manager";

import { backoffDelay } from "./backoff";
import type { BotConfig } from "./config";
import type { HealthStatus } from "./health";
import type { SteamBotHandlers } from "./steam";
import { snapshotOffer, type TradeOffer } from "./steam-mapping";
import { LIVE_SENT_STATES } from "./steam-payouts";

export class SteamPolling {
	private readonly config: BotConfig;
	private readonly handlers: SteamBotHandlers;
	private readonly isStopped: () => boolean;
	private readonly log: Logger;
	private readonly pollDataFile: string | null;
	private readonly status: HealthStatus;

	constructor(options: {
		config: BotConfig;
		handlers: SteamBotHandlers;
		isStopped: () => boolean;
		log: Logger;
		status: HealthStatus;
	}) {
		this.config = options.config;
		this.handlers = options.handlers;
		this.isStopped = options.isStopped;
		this.log = options.log;
		this.pollDataFile =
			options.config.DATA_DIR === "none"
				? null
				: join(options.config.DATA_DIR, "poll-data.json");
		this.status = options.status;
	}

	loadPollData(): unknown {
		if (!(this.pollDataFile && existsSync(this.pollDataFile))) {
			return undefined;
		}
		try {
			return JSON.parse(readFileSync(this.pollDataFile, "utf8"));
		} catch {
			return undefined;
		}
	}

	private reportSentOffer(offer: TradeOffer): void {
		if (this.isStopped() || !LIVE_SENT_STATES.has(offer.state)) {
			return;
		}
		this.handlers.onSecurityEvent({
			kind: "sent-offer",
			offerId: String(offer.id),
			state: offer.state,
		});
	}

	wire(manager: TradeOfferManager): void {
		manager.on("pollData", (data: unknown) => {
			if (this.isStopped() || !this.pollDataFile) {
				return;
			}
			try {
				writeFileSync(this.pollDataFile, JSON.stringify(data), { mode: 0o600 });
			} catch (error) {
				this.log.warn({ err: error }, "could not save poll data");
			}
		});

		manager.on("pollSuccess", () => {
			if (this.isStopped()) {
				return;
			}
			this.status.lastPollSuccessAt = Date.now();
			if (this.status.pollFailures > 0) {
				this.log.info({ after: this.status.pollFailures }, "polling recovered");
			}
			this.status.pollFailures = 0;
			manager.pollInterval = this.config.POLL_INTERVAL_MS;
		});

		manager.on("pollFailure", (err) => {
			if (this.isStopped()) {
				return;
			}
			this.status.pollFailures += 1;
			// Steam outage / rate limit: back off the poll interval (never below the configured one).
			manager.pollInterval = Math.max(
				this.config.POLL_INTERVAL_MS,
				backoffDelay(this.status.pollFailures, {
					baseMs: this.config.POLL_INTERVAL_MS,
					maxMs: 10 * 60_000,
				})
			);
			this.log.warn(
				{
					failures: this.status.pollFailures,
					message: err.message,
					nextPollMs: manager.pollInterval,
				},
				"trade offer poll failed"
			);
		});

		manager.on("newOffer", (offer: TradeOffer) => {
			if (this.isStopped()) {
				return;
			}
			this.handlers.onNewOffer(snapshotOffer(offer));
		});

		manager.on("sentOfferChanged", (offer: TradeOffer) =>
			this.reportSentOffer(offer)
		);

		manager.on(
			"offerList",
			(_filter, sent: TradeOffer[], received: TradeOffer[]) => {
				if (this.isStopped()) {
					return;
				}
				for (const offer of sent) {
					this.reportSentOffer(offer);
				}
				this.handlers.onPollOffers(received.map(snapshotOffer));
			}
		);
	}
}
