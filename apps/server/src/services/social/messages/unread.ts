// The number beside Messages in the menu (#249): conversations with something
// unread. A section of "what is new" (#1559), whose list says what counts.
import { ConversationModel, type mongoose } from "@hype/db";

import type { NewList } from "../../whats-new/lists";
import { type NewsPlayer, userObjectId } from "../../whats-new/player-lists";
import { blockedEitherWay } from "../block-checks";

/** More than this is a number no counter shows (99+). */
const LIMIT = 200;

export async function newMessages(
	player: NewsPlayer,
	since: Date
): Promise<NewList> {
	const asOf = new Date();
	const userId = userObjectId(player.id);
	const rows = await ConversationModel.find(
		{ lastAt: { $gt: since }, unread: { $gt: 0 }, userId },
		{ lastAt: 1, partnerId: 1 }
	)
		.sort({ lastAt: -1, _id: -1 })
		.limit(LIMIT)
		.lean<
			{
				_id: mongoose.Types.ObjectId;
				lastAt: Date;
				partnerId: mongoose.Types.ObjectId;
			}[]
		>();
	const blocked = await blockedEitherWay(
		userId,
		rows.map((row) => row.partnerId)
	);
	return {
		asOf,
		items: rows
			.filter((row) => !blocked.has(String(row.partnerId)))
			.map((row) => ({ at: row.lastAt, id: String(row._id) })),
	};
}

/**
 * Every private message the player has not read, for the line a game server
 * shows when they join (#1967). A blocked conversation counts nothing, as in
 * the inbox.
 */
export async function unreadMessages(
	userId: mongoose.Types.ObjectId
): Promise<number> {
	const rows = await ConversationModel.find(
		{ unread: { $gt: 0 }, userId },
		{ partnerId: 1, unread: 1 }
	)
		.sort({ lastAt: -1, _id: -1 })
		.limit(LIMIT)
		.lean<{ partnerId: mongoose.Types.ObjectId; unread: number }[]>();
	const blocked = await blockedEitherWay(
		userId,
		rows.map((row) => row.partnerId)
	);
	return rows
		.filter((row) => !blocked.has(String(row.partnerId)))
		.reduce((sum, row) => sum + row.unread, 0);
}
