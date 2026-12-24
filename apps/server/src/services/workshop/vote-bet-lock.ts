// What an open pool of bets fixes on its vote (#397). Players bet on this
// question, these options and this end, so an edit cannot change them until
// the bets are over.
import { VoteModel, VoteOptionModel } from "@hype/db";

import { type ClientSession, type ObjectId, WorkshopError } from "./common";
import { openPoolOf } from "./vote-bet-settle";

/** The edit form sends the end without its seconds. */
const MINUTE_MS = 60_000;

interface EditedTerms {
	allowMultiple: boolean;
	allowVotingTickets: boolean;
	endsAt: Date | null;
	title: string;
}

/**
 * Refuse an edit that changes what players bet on. Returns the stored end of a
 * vote with open bets, to keep; null when it has none and anything can change.
 * `options` are the edited ones, or null when the edit leaves them alone.
 */
export async function keepBetTerms(
	voteId: ObjectId,
	edit: EditedTerms,
	options: readonly string[] | null,
	session: ClientSession
): Promise<Date | null> {
	const pool = await openPoolOf(voteId, session);
	if (!pool) {
		return null;
	}
	const vote = await VoteModel.findById(voteId).session(session).lean();
	const rows = await VoteOptionModel.find({ voteId }, { text: 1 })
		.sort("position _id")
		.session(session)
		.lean();
	const stored = rows.map((row) => row.text);
	const moved = edit.endsAt
		? Math.abs(edit.endsAt.getTime() - pool.endsAt.getTime()) >= MINUTE_MS
		: true;
	const same =
		!(moved || edit.allowVotingTickets) &&
		edit.title.trim() === vote?.title &&
		edit.allowMultiple === Boolean(vote?.allowMultiple) &&
		(options === null ||
			(options.length === stored.length &&
				options.every((text, index) => text === stored[index])));
	if (!same) {
		throw new WorkshopError(
			409,
			"BETS_ON",
			"Players can bet on this vote, so its question, options, end date and voting rules cannot change"
		);
	}
	return pool.endsAt;
}
