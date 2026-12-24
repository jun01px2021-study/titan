// The saved record of a move (#246) and how staff see it.
import type { AccountMoveView } from "@hype/contracts/account-moves";
import { type AccountMove, AccountMoveModel, type mongoose } from "@hype/db";

type Id = mongoose.Types.ObjectId;
type Session = mongoose.ClientSession;

export type MoveRow = AccountMove & { _id: Id };

/** Field names cannot hold a dot or start with "$": collection names have neither. */
export type Counts = Record<string, number>;

export const toMoveView = (
	row: MoveRow,
	viewedId: string
): AccountMoveView => ({
	clashes: (row.clashes ?? {}) as Counts,
	createdAt: row.createdAt.toISOString(),
	finishedAt: row.finishedAt?.toISOString() ?? null,
	fromSteamId: row.fromSteamId,
	id: String(row._id),
	lastError: row.lastError ?? null,
	locked: String(row.shellUserId) === viewedId,
	reason: row.reason,
	shellUserId: String(row.shellUserId),
	status: row.status,
	toSteamId: row.toSteamId,
	userId: String(row.userId),
});

/** The move that brought this player to this Steam account, if it was made. */
export const findMove = (
	userId: Id | string,
	toSteamId: string,
	session: Session | null = null
): Promise<MoveRow | null> =>
	AccountMoveModel.findOne({ toSteamId, userId })
		.session(session)
		.lean<MoveRow>()
		.exec();

/** The latest move an account was part of, for its staff page. */
export async function latestMoveOf(
	userId: Id | string
): Promise<AccountMoveView | null> {
	const [locked, moved] = await Promise.all([
		AccountMoveModel.findOne({ shellUserId: userId }).lean<MoveRow>(),
		AccountMoveModel.findOne({ userId })
			.sort({ createdAt: -1 })
			.lean<MoveRow>(),
	]);
	const row = locked ?? moved;
	return row ? toMoveView(row, String(userId)) : null;
}
