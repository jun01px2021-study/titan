// The fixed total of a Piñata (#1770, numbers in @hype/contracts/pinata). Using
// one writes a GamePinata with all its pieces; every pickup in game takes one
// piece off it, so more can never be picked up than it holds. Ten minutes later
// the pieces nobody picked up (the player left, the map changed, the server
// stopped) are paid once to the player who hung it.
import {
	PINATA_BADGE_XP,
	PINATA_BADGES,
	PINATA_GEMS,
	PINATA_SETTLE_SECONDS,
} from "@hype/contracts/pinata";
import { GamePinataModel } from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";

import type { EventCtx } from "../core/registry";
import type { Reward } from "../core/rewards";
import { siteCtxIn } from "../core/site-ctx";
import type { ObjectId } from "../core/types";

/** A pickup this long after its Piñata was hung can no longer be one of its pieces. */
const PICKUP_WINDOW_MS = 5 * 60_000;
/** A settled record is kept this long, as the proof of what it paid. */
const KEEP_MS = 90 * 86_400_000;
/** Piñatas settled per run of the job. */
const SETTLE_LIMIT = 200;

/** The kinds of `economy.loot` a Piñata holds, and where its record counts them. */
const PIECES_LEFT = { gems: "gemsLeft", xpBadge: "xpBadgesLeft" } as const;

/** Inside the consume transaction: the Piñata with all its pieces. */
export async function hangPinata(
	ctx: EventCtx,
	owner: { steamId: string; userId: ObjectId }
): Promise<void> {
	const from = Math.max(ctx.occurredAt.getTime(), ctx.receivedAt.getTime());
	await GamePinataModel.create(
		[
			{
				consumeEventId: ctx.eventId,
				gemsLeft: PINATA_GEMS,
				hungAt: ctx.occurredAt,
				serverId: ctx.server._id,
				settleAt: new Date(from + PINATA_SETTLE_SECONDS * 1000),
				steamId: owner.steamId,
				userId: owner.userId,
				xpBadgesLeft: PINATA_BADGES,
			},
		],
		{ session: ctx.session }
	);
}

/**
 * Inside the refund transaction: a Piñata that never hung gives nothing. One
 * that already gave a piece cannot be refunded. Without a record (used before
 * Piñatas had one) the refund goes on.
 */
export async function unhangPinata(
	ctx: EventCtx,
	consumeEventId: string
): Promise<void> {
	const { deletedCount } = await GamePinataModel.deleteOne(
		{
			consumeEventId,
			gemsLeft: PINATA_GEMS,
			settledAt: null,
			xpBadgesLeft: PINATA_BADGES,
		},
		{ session: ctx.session }
	);
	if (deletedCount > 0) {
		return;
	}
	const used = await GamePinataModel.exists({ consumeEventId }).session(
		ctx.session
	);
	if (used) {
		ctx.reject("NOT_REFUNDABLE", "This Piñata already gave some of its loot");
	}
}

/**
 * Takes the picked-up piece off the Piñata that hangs or hung on this server
 * (two never overlap, PINATA_GAP_SECONDS). PINATA_EMPTY when it has none left.
 */
export async function claimPinataPiece(
	ctx: EventCtx,
	kind: keyof typeof PIECES_LEFT
): Promise<void> {
	const since = new Date(ctx.occurredAt.getTime() - PICKUP_WINDOW_MS);
	const pinata = await GamePinataModel.findOne(
		{
			hungAt: { $gte: since, $lte: ctx.occurredAt },
			serverId: ctx.server._id,
		},
		{ _id: 1 },
		{ session: ctx.session }
	)
		.sort({ hungAt: -1 })
		.lean();
	const left = PIECES_LEFT[kind];
	const claimed =
		pinata &&
		(await GamePinataModel.findOneAndUpdate(
			{ _id: pinata._id, [left]: { $gt: 0 }, settledAt: null },
			{ $inc: { [left]: -1 } },
			{ projection: { _id: 1 }, session: ctx.session }
		).lean());
	if (!claimed) {
		ctx.reject("PINATA_EMPTY", "This Piñata has none of these left");
	}
}

/** What the player who hung it gets for the pieces nobody picked up. */
function restOf(left: { gemsLeft: number; xpBadgesLeft: number }): Reward[] {
	const rewards: Reward[] = [];
	if (left.gemsLeft > 0) {
		rewards.push({ amount: left.gemsLeft, kind: "gems" });
	}
	if (left.xpBadgesLeft > 0) {
		rewards.push({
			baseMilliXp: left.xpBadgesLeft * PINATA_BADGE_XP * 1000,
			exact: true,
			kind: "xp",
			noLevelRewards: true,
			reason: "loot:pinata",
		});
	}
	return rewards;
}

/** Pays the rest of one Piñata, once. False when another run already did. */
async function settleOne(id: ObjectId, now: Date): Promise<boolean> {
	return await withTransaction(async (session) => {
		// `gemsLeft` and `xpBadgesLeft` stay: they say what the rest was.
		const pinata = await GamePinataModel.findOneAndUpdate(
			{ _id: id, settledAt: null },
			{
				$set: {
					expiresAt: new Date(now.getTime() + KEEP_MS),
					settledAt: now,
				},
			},
			{ returnDocument: "after", session }
		).lean();
		if (!pinata) {
			return false;
		}
		const rewards = restOf(pinata);
		if (rewards.length === 0) {
			return true;
		}
		const ctx = await siteCtxIn(
			{
				ledgerRef: { id, type: "GamePinata" },
				now,
				type: "site.pinata.settle",
				userId: pinata.userId,
			},
			session
		);
		// No profile any more (deleted account): nobody to pay.
		await ctx?.rewards.grant(pinata.userId, rewards, {
			reason: "loot:pinata",
		});
		return true;
	});
}

/**
 * Pays what nobody picked up of every Piñata that is due. Each in its own
 * transaction: a failed one is tried again in the next run and does not hold
 * up the others. Returns how many were settled.
 */
export async function settlePinatas(
	now = new Date(),
	signal?: AbortSignal
): Promise<number> {
	const due = await GamePinataModel.find(
		{ settleAt: { $lte: now }, settledAt: null },
		{ _id: 1 }
	)
		.sort({ settleAt: 1 })
		.limit(SETTLE_LIMIT)
		.lean();
	let settled = 0;
	const errors: unknown[] = [];
	for (const { _id } of due) {
		if (signal?.aborted) {
			break;
		}
		try {
			// biome-ignore lint/performance/noAwaitInLoops: one Piñata at a time
			if (await settleOne(_id, now)) {
				settled += 1;
			}
		} catch (error) {
			errors.push(error);
		}
	}
	if (errors.length > 0) {
		const reasons = errors.map((e) => (e instanceof Error ? e.message : e));
		throw new AggregateError(
			errors,
			`Piñata payout failed: ${reasons.join("; ")}`
		);
	}
	return settled;
}
