// `store.buddy` (#935): whether the two players of a Buddy Bond are close to
// each other. The game server only says that they are; the percentage, how long
// one report counts and the longest a bond lasts are decided here, and
// ./buddy-active.ts adds the bonus to the other XP boosts.
import {
	BuddyBondModel,
	GameEventModel,
	GameStoreRefundModel,
	ProfileModel,
} from "@hype/db";
import {
	BUDDY_BOND_FUNCTION,
	BUDDY_BOND_MAX_SECONDS,
	BUDDY_BOND_NEAR_SECONDS,
	parseEventId,
	type StoreBuddyPayload,
	type StoreBuddyResult,
	type StoreConsumeResult,
} from "@hype/game-contract";

import type { EventCtx } from "../core/registry";
import type { ObjectId } from "../core/types";
import { ownerOf } from "./items";

/** Checks the player's consume that started the bond; when the bond ends. */
async function bondEnd(
	ctx: EventCtx,
	steamId: string,
	consumeEventId: string
): Promise<Date> {
	const parsed = parseEventId(consumeEventId);
	if (!parsed || parsed.installId !== ctx.install.installId) {
		ctx.reject("BUDDY_NOT_FOUND", "Unknown Buddy Bond");
	}
	const consume = await GameEventModel.findOne(
		{ installId: parsed.installId, seq: parsed.seq },
		{ appliedAt: 1, result: 1, status: 1, steamId: 1, type: 1 },
		{ session: ctx.session }
	).lean<{
		appliedAt?: Date;
		result?: StoreConsumeResult;
		status: string;
		steamId: string | null;
		type: string;
	}>();
	if (
		consume?.type !== "store.consume" ||
		consume.status !== "applied" ||
		consume.result?.item.function !== BUDDY_BOND_FUNCTION ||
		consume.steamId !== steamId
	) {
		ctx.reject("BUDDY_NOT_FOUND", "Unknown Buddy Bond");
	}
	const refunded = await GameStoreRefundModel.exists({
		consumeEventId,
	}).session(ctx.session);
	if (refunded) {
		ctx.reject("BUDDY_NOT_FOUND", "This Buddy Bond never started");
	}
	const end = new Date(
		(consume.appliedAt?.getTime() ?? 0) + BUDDY_BOND_MAX_SECONDS * 1000
	);
	if (end <= ctx.occurredAt) {
		ctx.reject("BUDDY_EXPIRED", "This Buddy Bond is over");
	}
	return end;
}

export async function applyBuddy(
	ctx: EventCtx,
	payload: StoreBuddyPayload
): Promise<StoreBuddyResult> {
	const owner = ownerOf(ctx);
	const eventId = payload.consumeEventId;
	const expiresAt = await bondEnd(ctx, owner.steamId, eventId);
	const buddy = await ProfileModel.findOne(
		{ steamId: payload.buddySteamId },
		{ userId: 1 },
		{ session: ctx.session }
	).lean<{ userId?: ObjectId | null }>();
	const bond = await BuddyBondModel.findOne(
		{ eventId },
		{ buddySteamId: 1 },
		{ session: ctx.session }
	).lean();
	if (
		payload.buddySteamId === owner.steamId ||
		String(buddy?.userId) === String(owner.userId) ||
		(bond && bond.buddySteamId !== payload.buddySteamId)
	) {
		ctx.reject("BUDDY_NOT_FOUND", "Not the teammate of this Buddy Bond");
	}
	const seconds = payload.near ? BUDDY_BOND_NEAR_SECONDS : 0;
	await BuddyBondModel.updateOne(
		{ eventId },
		{
			$set: {
				buddyUserId: buddy?.userId ?? null,
				nearUntil: new Date(ctx.occurredAt.getTime() + seconds * 1000),
			},
			$setOnInsert: {
				buddySteamId: payload.buddySteamId,
				expiresAt,
				serverId: ctx.server._id,
				steamId: owner.steamId,
				userId: owner.userId,
			},
		},
		{ session: ctx.session, upsert: true }
	);
	return { near: payload.near };
}
