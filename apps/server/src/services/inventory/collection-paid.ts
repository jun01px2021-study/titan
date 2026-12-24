// Slotting pays XP once per item for a player and once per copy whoever owns
// it (#1821), so taking an item out and slotting it again pays nothing. The
// item history remembers it: it is only ever added to.
import {
	type ItemHistoryEvent,
	ItemHistoryModel,
	type mongoose,
} from "@hype/db";

import { oid } from "./owned-counts";

type Id = string | mongoose.Types.ObjectId;

interface PaidCopy {
	itemId: Id;
	serial?: number | null;
}

/** `banked`: put in the book. `used`: the same before a copy could come back. */
const PUT_IN_EVENTS: ItemHistoryEvent[] = ["banked", "used"];
const PUT_IN = { event: { $in: PUT_IN_EVENTS }, via: "collection" };

/** Which of `copies` `userId` gets no slotting XP for any more. */
export async function slottingPaid(
	userId: Id,
	copies: readonly PaidCopy[],
	session?: mongoose.ClientSession
): Promise<(copy: PaidCopy) => boolean> {
	if (copies.length === 0) {
		return () => false;
	}
	const player = oid(userId);
	const serials = copies.flatMap(({ serial }) => (serial ? [serial] : []));
	const entries = await ItemHistoryModel.find(
		{
			$or: [
				{
					...PUT_IN,
					itemId: { $in: copies.map(({ itemId }) => oid(itemId)) },
					userIds: player,
				},
				...(serials.length > 0
					? [{ ...PUT_IN, serial: { $in: serials } }]
					: []),
			],
		},
		{ _id: 0, itemId: 1, serial: 1, userIds: 1 },
		{ session }
	).lean<{ itemId: Id; serial: number; userIds: Id[] }[]>();
	const paidSerials = new Set(entries.map(({ serial }) => serial));
	const paidItems = new Set(
		entries
			.filter(({ userIds }) =>
				userIds.some((id) => String(id) === String(player))
			)
			.map(({ itemId }) => String(itemId))
	);
	return ({ itemId, serial }) =>
		paidItems.has(String(itemId)) || (serial ? paidSerials.has(serial) : false);
}
