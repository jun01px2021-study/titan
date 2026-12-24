// One-time data step (#262): votes and polls that were open when the
// `vote-notices` job first ran get a row too, so who voted in them is told the
// result. They are not announced, and what had closed by then is left out. A
// marker in `data_migrations` makes a re-run a no-op.
import {
	mongoose,
	PollModel,
	VoteModel,
	type VoteNoticeKind,
	VoteNoticeModel,
} from "@hype/db";
import { isDuplicateKeyError } from "@hype/db/lib/errors";
import { withTransaction } from "@hype/db/lib/tx";

export const VOTE_NOTICES_SEED_ID = "vote-notices-open-votes";

interface Marker {
	_id: string;
	at: Date;
	/** Rows added. */
	rows: number;
}

const markers = () => mongoose.connection.collection<Marker>("data_migrations");

async function openSubjects(now: Date, session: mongoose.ClientSession) {
	const votes = await VoteModel.find(
		{
			$or: [{ endsAt: null }, { endsAt: { $gt: now } }],
			deleted: { $ne: true },
			result: { $nin: ["accepted", "closed", "closed_mod"] },
		},
		{ _id: 1 },
		{ session }
	).lean();
	// A poll without an end has no result to tell.
	const polls = await PollModel.find(
		{
			$expr: {
				$gt: [{ $add: ["$createdAt", { $multiply: ["$length", 1000] }] }, now],
			},
			length: { $gt: 0 },
		},
		{ _id: 1 },
		{ session }
	).lean();
	const rows = (
		kind: VoteNoticeKind,
		found: { _id: mongoose.Types.ObjectId }[]
	) => found.map(({ _id }) => ({ kind, subjectId: _id }));
	return [...rows("vote", votes), ...rows("forum-poll", polls)];
}

async function seedOnce(
	now: Date,
	session: mongoose.ClientSession
): Promise<void> {
	const subjects = await openSubjects(now, session);
	let rows = 0;
	if (subjects.length > 0) {
		const written = await VoteNoticeModel.bulkWrite(
			subjects.map((subject) => ({
				updateOne: {
					filter: subject,
					// One made since the deploy has its row, and is announced.
					update: {
						$setOnInsert: { createdAt: now, cursor: null, phase: "open" },
					},
					upsert: true,
				},
			})),
			{ session }
		);
		rows = written.upsertedCount;
	}
	await markers().insertOne(
		{ _id: VOTE_NOTICES_SEED_ID, at: now, rows },
		{ session }
	);
}

/** Run the step unless it ran before (here or on another replica). */
export async function seedVoteNotices(now: Date): Promise<void> {
	if (await markers().findOne({ _id: VOTE_NOTICES_SEED_ID })) {
		return;
	}
	try {
		await withTransaction((session) => seedOnce(now, session));
	} catch (error) {
		// Another replica wrote the marker first.
		if (!isDuplicateKeyError(error)) {
			throw error;
		}
	}
}
