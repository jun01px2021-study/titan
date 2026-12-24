// Art piece drops (#301): rolls of their own at the end of a round and of a
// finished MvM mission, so nothing that dropped before drops less. Every piece
// is equally likely. How often: @hype/contracts/art-pieces.
//
// To count them: `maps.round.end` and `mvm.mission.complete` events with
// `extra.art`.
import { ART_DROPS, ART_PIECE_LEGACY_IDS } from "@hype/contracts/art-pieces";
import { GamePresenceModel, ProfileModel, StoreItemModel } from "@hype/db";
import { pickWeighted, randomInt } from "@hype/db/lib/fair";

import type { EventCtx } from "../core/registry";
import type { ObjectId } from "../core/types";

export interface ArtDrop {
	name: string;
	steamId: string;
}

type DropCtx = Pick<EventCtx, "rewards" | "session">;

/**
 * A random piece for one player. Null for someone without an account, and while
 * the catalog does not have the picked piece.
 */
async function givePiece(
	ctx: DropCtx,
	steamId: string,
	reason: "loot:match" | "loot:mission"
): Promise<ArtDrop | null> {
	const legacyId = pickWeighted(ART_PIECE_LEGACY_IDS, () => 1);
	const item = await StoreItemModel.findOne(
		{ legacyId, retiredAt: null },
		{ name: 1 },
		{ session: ctx.session }
	).lean();
	const profile = item
		? await ProfileModel.findOne(
				{ steamId },
				{ userId: 1 },
				{ session: ctx.session }
			).lean<{ userId?: ObjectId }>()
		: null;
	if (!(item && profile?.userId)) {
		return null;
	}
	await ctx.rewards.grant(
		profile.userId,
		[
			{
				// The plugins of these events show no items.
				found: { method: "drop", untold: true },
				itemRef: String(item._id),
				kind: "item",
				qty: 1,
			},
		],
		{ reason }
	);
	return { name: item.name, steamId };
}

async function giveEach(
	ctx: DropCtx,
	steamIds: readonly string[],
	reason: "loot:match" | "loot:mission"
): Promise<ArtDrop[]> {
	const drops: ArtDrop[] = [];
	for (const steamId of steamIds) {
		// biome-ignore lint/performance/noAwaitInLoops: grants are ordered inside one transaction
		const drop = await givePiece(ctx, steamId, reason);
		if (drop) {
			drops.push(drop);
		}
	}
	return drops;
}

/**
 * The seconds of a round one player is paid for: only while they were on the
 * server, and never more than ART_DROPS.roundMinutesMax.
 */
export function paidSeconds(
	roundSeconds: number,
	joinedAt: Date,
	endedAt: Date
): number {
	const here = Math.floor((endedAt.getTime() - joinedAt.getTime()) / 1000);
	return Math.max(
		0,
		Math.min(roundSeconds, here, ART_DROPS.roundMinutesMax * 60)
	);
}

/** One roll for each player on RED or BLU at the end of a round. */
export async function dropRoundArt(
	ctx: Pick<EventCtx, "occurredAt" | "rewards" | "server" | "session">,
	round: { players: readonly { steamId: string }[]; seconds: number },
	secondsPerPiece: number = ART_DROPS.minutesPerPiece * 60
): Promise<ArtDrop[]> {
	const steamIds = [...new Set(round.players.map(({ steamId }) => steamId))];
	if (steamIds.length === 0) {
		return [];
	}
	// An event sent late may find the session closed already.
	const presences = await GamePresenceModel.find(
		{
			$or: [{ endedAt: null }, { endedAt: { $gte: ctx.occurredAt } }],
			serverId: ctx.server._id,
			startedAt: { $lte: ctx.occurredAt },
			steamId: { $in: steamIds },
		},
		{ startedAt: 1, steamId: 1 },
		{ session: ctx.session }
	).lean();
	const joinedAt = new Map(
		presences.map(({ startedAt, steamId }) => [steamId, startedAt])
	);
	const lucky = steamIds.filter((steamId) => {
		const from = joinedAt.get(steamId);
		return (
			from !== undefined &&
			randomInt(0, secondsPerPiece) <
				paidSeconds(round.seconds, from, ctx.occurredAt)
		);
	});
	return await giveEach(ctx, lucky, "loot:match");
}

/**
 * One roll for each player a finished mission paid its bonus, like the
 * blueprints (./blueprint-drops.ts): the rules of the bonus are the rules of
 * the drop.
 */
export function dropMissionArt(
	ctx: DropCtx,
	steamIds: Iterable<string>,
	oneIn: number = ART_DROPS.mission
): Promise<ArtDrop[]> {
	const lucky = [...steamIds].filter(() => randomInt(0, oneIn) === 0);
	return giveEach(ctx, lucky, "loot:mission");
}
