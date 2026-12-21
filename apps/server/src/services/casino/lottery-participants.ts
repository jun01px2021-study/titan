// Who is in a lottery round (titantf/titan#1227): every player with tickets
// or items in the pot, the most put in first, and for a drawn round its
// winner. Players are shown the way the item history shows them: a private
// profile or inventory is "A private player" (no name, avatar or link) to
// everyone but that player and staff. The totals are cached per round (a few
// seconds while open, longer once drawn); the masking runs per viewer.
import {
	LOTTERY_PARTICIPANTS_MAX,
	type LotteryParticipants,
} from "@hype/contracts/lottery-participants";
import { LotteryItemModel, LotteryModel, LotteryTicketModel } from "@hype/db";

import {
	type HistoryViewer,
	loadHistoryPlayers,
} from "../inventory/history-players";
import { cached } from "../stats/cache";
import type { LotteryDoc } from "./lottery";
import type { ObjectId } from "./types";

/** How long the totals of an open round are reused (tickets sell all week). */
export const OPEN_TTL_MS = 10_000;
/** A drawn round never changes. */
export const DRAWN_TTL_MS = 10 * 60_000;

/** One player's share of a round before the names are looked up. */
export interface ParticipantTotal {
	amount: number;
	items: number;
	tickets: number;
	userId: string;
}

/** Most put in first: item value, then tickets, then the older account id. */
export const byAmount = (a: ParticipantTotal, b: ParticipantTotal) =>
	b.amount - a.amount ||
	b.tickets - a.tickets ||
	a.userId.localeCompare(b.userId);

/**
 * Tickets and contributed items of a round per player, sorted. Items the
 * coinflip house cut pooled are not counted: the player did not put them in.
 */
export async function participantTotals(
	lotteryId: ObjectId
): Promise<ParticipantTotal[]> {
	const [tickets, items] = await Promise.all([
		LotteryTicketModel.aggregate<{ _id: ObjectId; tickets: number }>([
			{ $match: { lotteryId } },
			{ $group: { _id: "$userId", tickets: { $sum: 1 } } },
		]),
		LotteryItemModel.aggregate<{
			_id: ObjectId;
			amount: number;
			items: number;
		}>([
			{
				$match: {
					lotteryId,
					source: { $ne: "coinflip" },
					userId: { $ne: null },
				},
			},
			{
				$group: {
					_id: "$userId",
					amount: { $sum: "$price" },
					items: { $sum: 1 },
				},
			},
		]),
	]);
	const byUser = new Map<string, ParticipantTotal>();
	const row = (id: ObjectId) => {
		const key = String(id);
		let found = byUser.get(key);
		if (!found) {
			found = { amount: 0, items: 0, tickets: 0, userId: key };
			byUser.set(key, found);
		}
		return found;
	};
	for (const t of tickets) {
		row(t._id).tickets = t.tickets;
	}
	for (const i of items) {
		const r = row(i._id);
		r.amount = Math.round(i.amount);
		r.items = i.items;
	}
	return [...byUser.values()].sort(byAmount);
}

const totalsOf = (lottery: LotteryDoc) =>
	cached(
		`lottery-participants:${String(lottery._id)}:${lottery.status}`,
		lottery.status === "drawn" ? DRAWN_TTL_MS : OPEN_TTL_MS,
		() => participantTotals(lottery._id)
	);

/**
 * The participants list of a round as `viewer` (null: signed out) sees it;
 * null when there is no such round.
 */
export async function lotteryParticipants(
	lotteryId: string,
	viewer: HistoryViewer | null
): Promise<LotteryParticipants | null> {
	const lottery = await LotteryModel.findById(lotteryId).lean<LotteryDoc>();
	if (!lottery) {
		return null;
	}
	const totals = await totalsOf(lottery);
	const shown = totals.slice(0, LOTTERY_PARTICIPANTS_MAX);
	const winnerId = lottery.winnerId ? String(lottery.winnerId) : null;
	const players = await loadHistoryPlayers(
		[...shown.map((t) => t.userId), winnerId],
		viewer
	);
	return {
		items: shown.flatMap((t, i) => {
			const player = players.get(t.userId);
			return player
				? [
						{
							amount: t.amount,
							items: t.items,
							mine: viewer?.id === t.userId,
							player,
							rank: i + 1,
							tickets: t.tickets,
							winner: t.userId === winnerId,
						},
					]
				: [];
		}),
		lottery: {
			endedAt: lottery.endedAt ? new Date(lottery.endedAt).toISOString() : null,
			id: String(lottery._id),
			itemCount: lottery.itemCount ?? 0,
			number: lottery.number,
			pot: lottery.pot ?? 0,
			rolledOver: Boolean(lottery.rolledOverTo),
			status: lottery.status === "drawn" ? "drawn" : "open",
			ticketCount: lottery.ticketCount ?? 0,
			winningTicket: lottery.winningTicket ?? null,
		},
		total: totals.length,
		winner: players.get(winnerId),
	};
}
