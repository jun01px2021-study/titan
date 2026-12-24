// "Interested" (#1922): the one notice everybody gets when enough players are
// interested in the same thing.
import {
	INTERESTED_NEEDED,
	INTERESTED_NOTICE,
} from "@hype/contracts/interested";
import { NotificationModel, ServerInterestModel } from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";

import type { Place } from "./places";

/**
 * Tells everybody who is interested and was not told yet, once enough are;
 * returns how many. Who presses after that gets theirs right away. The mark on
 * the rows and the notices commit together: of two requests that arrive at the
 * same moment one has to try again, and then finds everybody told.
 */
export const tellWhenEnough = (
	target: string,
	{ href, title }: Pick<Place, "href" | "title">,
	now: Date
): Promise<number> =>
	withTransaction(async (session) => {
		const rows = await ServerInterestModel.find(
			{ expiresAt: { $gt: now }, target },
			{ toldAt: 1, userId: 1 },
			{ session }
		).lean();
		const waiting = rows.filter((row) => !row.toldAt);
		if (rows.length < INTERESTED_NEEDED || waiting.length === 0) {
			return 0;
		}
		await ServerInterestModel.updateMany(
			{ _id: { $in: waiting.map((row) => row._id) }, toldAt: null },
			{ $set: { toldAt: now } },
			{ session }
		);
		await NotificationModel.insertMany(
			waiting.map((row) => ({
				category: "activity",
				message: `${rows.length} players want to play now. Press Join to go there.`,
				payload: { href, target },
				recipientId: row.userId,
				title: `Enough players for ${title}`,
				type: INTERESTED_NOTICE,
			})),
			{ session }
		);
		return waiting.length;
	});
