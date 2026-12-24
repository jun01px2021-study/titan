// Reward tickets had a ledger of their own until #1827 (`reward_ticket_entries`).
// Its rows move into the shared ledger once, with their ids and dates, and the
// balance they add up to goes on the profile. A moved row carries `movedAt`,
// so a run after a stop, or a second run, moves only what is left. The old
// rows and `reward_ticket_wallets` stay in the database as the backup.
import { type mongoose, RewardTicketEntryModel } from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";
import { type ImportedRow, importLedger } from "@hype/db/lib/wallet";

type Id = string | mongoose.Types.ObjectId;

interface OldRow {
	_id: mongoose.Types.ObjectId;
	actorId?: mongoose.Types.ObjectId | null;
	createdAt: Date;
	delta: number;
	meta?: Record<string, unknown> | null;
	note?: string;
	reason: string;
	refId?: string | null;
	refType?: string | null;
	shortfall?: number;
}

/** What a ticket row keeps in `meta`: who did it, why, and what was missing. */
export const ticketMeta = ({
	actorId,
	meta,
	note,
	shortfall,
}: {
	actorId?: Id | null;
	meta?: Record<string, unknown> | null;
	note?: string;
	shortfall?: number;
}): Record<string, unknown> => ({
	...meta,
	...(actorId ? { by: String(actorId) } : {}),
	...(note ? { note } : {}),
	...(shortfall ? { shortfall } : {}),
});

const toLedgerRow = (row: OldRow): ImportedRow => ({
	_id: row._id,
	createdAt: row.createdAt,
	delta: row.delta,
	meta: ticketMeta(row),
	reason: row.reason,
	refId: row.refId ?? undefined,
	refType: row.refType ?? undefined,
});

/**
 * Moves what one player still has in the old ledger; every change of a ticket
 * balance calls it first, in the same transaction. Returns the rows and the
 * tickets it moved.
 */
export async function moveOldTickets(
	userId: Id,
	session: mongoose.ClientSession
): Promise<{ entries: number; tickets: number }> {
	const rows = await RewardTicketEntryModel.find({ movedAt: null, userId })
		.sort({ createdAt: 1, _id: 1 })
		.session(session)
		.lean<OldRow[]>();
	if (rows.length === 0) {
		return { entries: 0, tickets: 0 };
	}
	const tickets = await importLedger(
		userId,
		"tickets",
		rows.map(toLedgerRow),
		session
	);
	await RewardTicketEntryModel.updateMany(
		{ _id: { $in: rows.map((row) => row._id) } },
		{ $set: { movedAt: new Date() } },
		{ session }
	);
	return { entries: rows.length, tickets };
}

/** Moves every player's old rows, one transaction each. */
export async function moveAllOldTickets(): Promise<{
	entries: number;
	players: number;
	tickets: number;
}> {
	const players = await RewardTicketEntryModel.distinct("userId", {
		movedAt: null,
	});
	const total = { entries: 0, players: players.length, tickets: 0 };
	for (const userId of players) {
		// biome-ignore lint/performance/noAwaitInLoops: one small transaction per player
		const moved = await withTransaction((session) =>
			moveOldTickets(userId, session)
		);
		total.entries += moved.entries;
		total.tickets += moved.tickets;
	}
	return total;
}
