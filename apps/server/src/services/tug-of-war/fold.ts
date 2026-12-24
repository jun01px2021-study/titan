// The rope of Black vs White (#380). A kill writes nothing here: once a minute
// this reads the XP ledger from where it stopped and adds it up. The moment it
// stopped at moves in the same transaction as the sums, so an XP entry counts
// once, whatever is repeated or runs twice at a time.
import { TUG_ACTIVE_XP } from "@hype/contracts/tug-of-war-rules";
import {
	mongoose,
	type TugEvent,
	TugEventModel,
	TugPlayerModel,
	XpEntryModel,
} from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";
import type { ClientSession, Types } from "mongoose";

import { addUp, PLAY_XP, type Teams, type XpRow } from "./score";

/** XP of the players of the event in [from, to), by user id. */
async function xpBetween(
	eventId: Types.ObjectId,
	from: Date,
	to: Date
): Promise<Map<string, number>> {
	const rows = await XpEntryModel.find(
		{ createdAt: { $gte: from, $lt: to }, reason: PLAY_XP },
		{ _id: 0, createdAt: 1, delta: 1, userId: 1 }
	).lean<XpRow[]>();
	if (rows.length === 0) {
		return new Map();
	}
	const earners = [
		...new Map(rows.map((r) => [String(r.userId), r.userId])).values(),
	];
	const players = await TugPlayerModel.find(
		{ eventId, userId: { $in: earners } },
		{ pickedAt: 1, userId: 1 }
	).lean();
	return addUp(
		rows,
		new Map(players.map((p) => [String(p.userId), p.pickedAt]))
	);
}

/** Active players and their XP, by side. */
async function sumTeams(
	eventId: Types.ObjectId,
	session: ClientSession
): Promise<Teams> {
	const groups = await TugPlayerModel.aggregate<{
		_id: "black" | "white";
		active: number;
		xp: number;
	}>(
		[
			{ $match: { eventId, xp: { $gte: TUG_ACTIVE_XP } } },
			{ $group: { _id: "$side", active: { $sum: 1 }, xp: { $sum: "$xp" } } },
		],
		{ session }
	);
	const teams: Teams = {
		black: { active: 0, xp: 0 },
		white: { active: 0, xp: 0 },
	};
	for (const { _id, active, xp } of groups) {
		teams[_id] = { active, xp };
	}
	return teams;
}

/**
 * Adds the XP earned from `event.foldedTo` until `to`. Returns the event after
 * it, or null when another run was first or the event is over.
 */
export async function foldUntil(
	event: Pick<TugEvent, "_id" | "foldedTo">,
	to: Date
): Promise<TugEvent | null> {
	const xp = await xpBetween(event._id, event.foldedTo, to);
	return await withTransaction(async (session) => {
		const moved = await TugEventModel.findOneAndUpdate(
			{
				_id: event._id,
				endsAt: { $gte: to },
				foldedTo: event.foldedTo,
				status: "live",
			},
			{ $set: { foldedTo: to } },
			{ returnDocument: "after", session }
		).lean<TugEvent>();
		if (!moved || xp.size === 0) {
			return moved;
		}
		await TugPlayerModel.bulkWrite(
			[...xp].map(([userId, earned]) => ({
				updateOne: {
					filter: {
						eventId: event._id,
						userId: new mongoose.Types.ObjectId(userId),
					},
					update: { $inc: { xp: earned } },
				},
			})),
			{ ordered: false, session }
		);
		const teams = await sumTeams(event._id, session);
		return await TugEventModel.findOneAndUpdate(
			{ _id: event._id },
			{ $set: teams },
			{ returnDocument: "after", session }
		).lean<TugEvent>();
	});
}
