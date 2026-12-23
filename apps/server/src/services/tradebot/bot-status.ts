// The bot's heartbeat and its single-instance lease.

import { TradeBotHeartbeatModel } from "@hype/db";

import { isDuplicateKey } from "../commerce/errors";
import { LEASE_TTL_MS, type TradebotConfig } from "./config";
import { wrapError } from "./errors";

export interface HeartbeatInput {
	healthy: boolean;
	instanceId: string;
	inventoryKeys?: number | null | undefined;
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
