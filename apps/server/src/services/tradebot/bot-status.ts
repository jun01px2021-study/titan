// The bot's heartbeat and its single-instance lease.

import type { BotOffersOff } from "@hype/contracts/bot-exchange";
import { TradeBotHeartbeatModel } from "@hype/db";

import { isDuplicateKey } from "../commerce/errors";
import { LEASE_TTL_MS, orderOffersOpen, type TradebotConfig } from "./config";
import { wrapError } from "./errors";
import { offerRoom } from "./offer-limit";

export interface HeartbeatInput {
	healthy: boolean;
	instanceId: string;
	inventoryKeys?: number | null | undefined;
	/** The bot can send the trade offer for an order (its own switch is on). */
	orderOffers?: boolean | undefined;
	paused: boolean;
}

/**
 * Bot heartbeat + single-instance lease: only the instance holding the lease
 * (renewed within LEASE_TTL_MS) may heartbeat; another instance gets 409.
 */
export async function recordHeartbeat(
	input: HeartbeatInput,
	now = new Date()
): Promise<{ leaseTtlMs: number }> {
	try {
		await TradeBotHeartbeatModel.updateOne(
			{
				_id: "bot",
				$or: [
					{ instanceId: input.instanceId },
					{ at: { $lt: new Date(now.getTime() - LEASE_TTL_MS) } },
				],
			},
			{
				$set: {
					at: now,
					healthy: input.healthy,
					instanceId: input.instanceId,
					inventoryKeys: input.inventoryKeys ?? null,
					orderOffers: input.orderOffers ?? false,
					paused: input.paused,
				},
			},
			{ upsert: true }
		);
	} catch (error) {
		if (isDuplicateKey(error)) {
			throw wrapError(
				error,
				409,
				"LEASE_HELD",
				"Another trade bot instance holds the lease"
			);
		}
		throw error;
	}
	return { leaseTtlMs: LEASE_TTL_MS };
}

/** Graceful shutdown: give the lease up so a replacement can start at once. */
export async function releaseLease(instanceId: string): Promise<void> {
	await TradeBotHeartbeatModel.updateOne(
		{ _id: "bot", instanceId },
		{ $set: { at: new Date(0), healthy: false } }
	);
}

interface Heartbeat {
	at: Date;
	healthy?: boolean;
	orderOffers?: boolean;
	paused?: boolean;
}

async function heartbeatPasses(
	config: TradebotConfig,
	now: Date,
	passes: (heartbeat: Heartbeat) => boolean
): Promise<boolean> {
	if (config.heartbeatMaxAgeMs === null) {
		return true;
	}
	const hb = await TradeBotHeartbeatModel.findById("bot").lean<Heartbeat>();
	return Boolean(
		hb &&
			passes(hb) &&
			hb.at.getTime() > now.getTime() - config.heartbeatMaxAgeMs
	);
}

/** A bot is alive (recent heartbeat) and not paused. */
export const botOnline = (
	config: TradebotConfig,
	now = new Date()
): Promise<boolean> => heartbeatPasses(config, now, (hb) => !hb.paused);

/** Alive, not paused, and it says itself that it works. */
export const botWorks = (
	config: TradebotConfig,
	now = new Date()
): Promise<boolean> =>
	heartbeatPasses(config, now, (hb) => !hb.paused && hb.healthy === true);

export interface BotStatus {
	/** Why it sends no offer for an order now; null = it does. */
	offersOff: BotOffersOff | null;
	/** A bot is alive (recent heartbeat) and not paused. */
	online: boolean;
	/** It also sends the trade offers for orders, the site wants that, and one more may be open. */
	sendsOffers: boolean;
}

/** `orderId`: asked for this order, whose own offer takes no place. */
export async function botStatus(
	config: TradebotConfig,
	now = new Date(),
	orderId?: string
): Promise<BotStatus> {
	const wanted = orderOffersOpen(config);
	let sends = config.heartbeatMaxAgeMs === null;
	const online = await heartbeatPasses(config, now, (hb) => {
		sends = hb.orderOffers === true;
		return !hb.paused;
	});
	let offersOff: BotOffersOff | null = null;
	if (!(wanted && sends)) {
		offersOff = "off";
	} else if (!online) {
		offersOff = "offline";
	} else if (!(await offerRoom(config, now, orderId))) {
		offersOff = "busy";
	}
	return { offersOff, online, sendsOffers: offersOff === null };
}
