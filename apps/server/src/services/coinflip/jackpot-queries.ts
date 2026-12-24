// Super Jackpot read models (legacy load_superjackpot*.php,
// find_superjackpot_winner.php, load_superjackpot_fair.php).

import type {
	JackpotCurrent,
	JackpotResult,
	JackpotRound,
	JackpotRoundUpdates,
	JackpotVerification,
	JackpotViewer,
} from "@hype/contracts/coinflip";
import type { CursorPage } from "@hype/contracts/pagination";
import { JackpotItemModel, JackpotModel, type mongoose } from "@hype/db";
import { createdIsoOf } from "@hype/db/lib/created-at";
import { cursorFilter, cursorPage } from "@hype/db/lib/pagination";

import {
	jackpotHash,
	nextDrawTime,
	roundTickets,
	ticketRanges,
	winningTicket,
} from "./fair";
import {
	chanceOf,
	ensureCurrentRound,
	type JackpotRow,
	potText,
} from "./jackpot";
import { type PotItemRow, potItemViews } from "./pot-items";
import { sharedRead } from "./read-cache";
import { cardFor, playerCards } from "./users";

interface JackpotItemRow extends PotItemRow {
	jackpotId: mongoose.Types.ObjectId;
	userId: mongoose.Types.ObjectId;
}

async function roundViews(rows: JackpotRow[]): Promise<JackpotRound[]> {
	if (rows.length === 0) {
		return [];
	}
	const items = await JackpotItemModel.find({
		jackpotId: { $in: rows.map((r) => r._id) },
	})
		.sort({ price: -1 })
		.lean<JackpotItemRow[]>();
	const [cards, views] = await Promise.all([
		playerCards(
			rows.flatMap((r) => [r.winnerId, ...r.participants.map((p) => p.userId)])
		),
		potItemViews(items),
	]);
	const now = new Date();
	return rows.map((r) => {
		const roundItems = items.filter((i) => i.jackpotId.equals(r._id));
		const tickets = roundTickets(r);
		const ranges = ticketRanges(tickets);
		const participants = r.participants
			.map((p, idx) => ({
				chance: chanceOf(tickets, idx),
				coins: p.coins ?? 0,
				deposit: p.deposit,
				firstDepositAt: p.firstDepositAt.toISOString(),
				items: roundItems
					.filter((i) => i.userId.equals(p.userId))
					.flatMap((i) => views.get(String(i._id)) ?? []),
				player: cardFor(cards, p.userId, p.steamId),
				tickets: ranges[idx] ?? { from: 0, to: 0 },
			}))
			.reverse();
		return {
			coins: r.coins ?? 0,
			createdAt: createdIsoOf(r),
			drawAt: r.drawAt ? r.drawAt.toISOString() : null,
			ended: r.ended,
			endedAt: r.endedAt ? r.endedAt.toISOString() : null,
			hash: r.hash,
			itemCount: r.itemCount,
			nextDrawAt: (r.drawAt ?? nextDrawTime(now)).toISOString(),
			participants,
			publicSeed: r.publicSeed,
			round: r.round,
			sum: r.sum,
			winner: cardFor(cards, r.winnerId, r.winnerSteamId ?? ""),
			winnerChance: r.winnerChance ?? null,
			winningTicket: r.ended ? (r.winningTicket ?? null) : null,
		};
	});
}

const viewerState = (
	view: JackpotRound,
	viewerId: string | null
): JackpotViewer | null => {
	if (!viewerId) {
		return null;
	}
	const mine = view.participants.find((p) => p.player?.userId === viewerId);
	return {
		chance: mine?.chance ?? 0,
		coins: mine?.coins ?? 0,
		entered: Boolean(mine),
	};
};

/** Current round (legacy load_superjackpot.php). */
export async function getCurrentRound(
	viewerId: string | null
): Promise<JackpotCurrent> {
	// The round is the same for everyone (shared micro-cache); only the
	// viewer's entry is per request.
	const view = await sharedRead("jackpot-current", async () => {
		const row = await ensureCurrentRound();
		const [current] = await roundViews([row]);
		if (!current) {
			throw new Error("unreachable");
		}
		return current;
	});
	return { round: view, viewer: viewerState(view, viewerId) };
}

/** One round by its number; an ended one includes the result. */
export async function getRoundUpdates(
	round: number,
	viewerId: string | null
): Promise<JackpotRoundUpdates | null> {
	const row = await JackpotModel.findOne({ round }).lean<JackpotRow>();
	if (!row) {
		return null;
	}
	const [view] = await roundViews([row]);
	if (!view) {
		return null;
	}
	return { round: view, viewer: viewerState(view, viewerId) };
}

/** Winner announcement (legacy find_superjackpot_winner.php). */
export async function getRoundResult(
	round: number,
	viewerId: string | null
): Promise<JackpotResult | null> {
	const row = await JackpotModel.findOne({ round }).lean<JackpotRow>();
	if (!row) {
		return null;
	}
	if (!(row.ended && row.winnerId)) {
		return {
			chance: 0,
			coins: row.coins ?? 0,
			ended: false,
			message: null,
			round: row.round,
			sum: row.sum,
			winner: null,
			youWon: false,
		};
	}
	const cards = await playerCards([row.winnerId]);
	const winner = cardFor(cards, row.winnerId, row.winnerSteamId ?? "");
	const winnerId = String(row.winnerId);
	const youWon = winnerId === viewerId;
	const chance =
		row.winnerChance ??
		chanceOf(
			roundTickets(row),
			row.participants.findIndex((p) => String(p.userId) === winnerId)
		);
	return {
		chance,
		coins: row.coins ?? 0,
		ended: true,
		message: `${youWon ? "YOU" : (winner?.name ?? "Someone")} ${youWon ? "have" : "has"} won the ${potText(row)} jackpot with a ${chance.toFixed(2)}% chance of winning!`,
		round: row.round,
		sum: row.sum,
		winner,
		youWon,
	};
}

/** Ended rounds newest first (legacy load_superjackpot_history.php, cursor-paginated). */
export async function getJackpotHistory(
	cursor: string | undefined,
	limit: number
): Promise<CursorPage<JackpotRound>> {
	const rows = await JackpotModel.find({
		ended: true,
		...cursorFilter(cursor, "round", -1),
	})
		.sort([
			["round", -1],
			["_id", -1],
		])
		.limit(limit + 1)
		.lean<JackpotRow[]>();
	const page = cursorPage(rows, limit, (r) => ({ id: r._id, v: r.round }));
	return { items: await roundViews(page.items), nextCursor: page.nextCursor };
}

/** Provably-fair lookup by hash, ended rounds only (legacy load_superjackpot_fair.php). */
export async function verifyJackpot(
	hash: string
): Promise<JackpotVerification | null> {
	const row = await JackpotModel.findOne({ ended: true, hash })
		.select("+serverSeed +winningFactor")
		.lean<JackpotRow>();
	if (!(row?.serverSeed && row.winningFactor && row.winnerId)) {
		return null;
	}
	const cards = await playerCards([row.winnerId]);
	const computedHash = jackpotHash(
		row.serverSeed,
		row.publicSeed,
		row.round,
		row.winningFactor
	);
	return {
		coins: row.coins ?? 0,
		computedHash,
		createdAt: createdIsoOf(row),
		endedAt: row.endedAt ? row.endedAt.toISOString() : null,
		hash: row.hash,
		matches: computedHash === row.hash,
		publicSeed: row.publicSeed,
		round: row.round,
		serverSeed: row.serverSeed,
		sum: row.sum,
		winner: cardFor(cards, row.winnerId, row.winnerSteamId ?? ""),
		winningFactor: row.winningFactor,
		winningTicket: winningTicket(roundTickets(row), row.winningFactor),
	};
}
