// One update for the versions of a balance list saved close together (#2035).
// It says what they changed from the first to the last; when they changed
// nothing in the end, it is taken back. The versions themselves all stay.
import { balanceDiffs } from "@hype/contracts/balance/changes";
import type {
	BalanceChange,
	BalanceListId,
} from "@hype/contracts/balance/lists";
import { UPDATE_BODY_FORMAT, updatePath } from "@hype/contracts/updates-limits";
import { BalanceVersionModel, mongoose, UpdateEntryModel } from "@hype/db";

import { freeSlug } from "../updates/slug";
import { balanceNews, worthTelling } from "./news";

type Id = mongoose.Types.ObjectId;

/** How long after its first version a run takes in more of them. */
const NEWS_RUN_MS = 12 * 3_600_000;
/** How long the update shows in the games, from the last version on. */
const IN_GAME_MS = 7 * 86_400_000;

/** What a version keeps about its update. */
export interface VersionNews {
	/** The version before the run: what the update compares with. */
	newsFrom: number;
	/** The update of the run, also when it was taken back; null: none yet. */
	newsId: Id | null;
}

interface Live {
	changes: BalanceChange[];
	number: number;
}

interface NewsSave {
	/** The list as it is after this save. */
	changes: BalanceChange[];
	list: BalanceListId;
	/** The version before this save. */
	live: Live;
	now: Date;
	session: mongoose.ClientSession;
	userId: string;
}

/** The run this save belongs to; null when it starts one. */
async function openRun({
	list,
	live,
	now,
	session,
}: NewsSave): Promise<(VersionNews & { before: BalanceChange[] }) | null> {
	const last = await BalanceVersionModel.findOne({ list, number: live.number })
		.select("newsFrom newsId")
		.session(session)
		.lean<Partial<VersionNews>>();
	const from = last?.newsFrom ?? null;
	if (from === null) {
		return null;
	}
	const docs = await BalanceVersionModel.find({
		list,
		number: { $in: [from, from + 1] },
	})
		.select("changes createdAt number")
		.session(session)
		.lean<{ changes: BalanceChange[]; createdAt: Date; number: number }[]>();
	const first = docs.find((doc) => doc.number === from + 1);
	if (!first || now.getTime() - first.createdAt.getTime() >= NEWS_RUN_MS) {
		return null;
	}
	return {
		// No version 0 in the database: that is the file.
		before: docs.find((doc) => doc.number === from)?.changes ?? [],
		newsFrom: from,
		newsId: last?.newsId ?? null,
	};
}

const textOf = (news: ReturnType<typeof balanceNews>) => ({
	body: { format: UPDATE_BODY_FORMAT, text: news.body },
	summary: news.summary,
	title: news.title,
});

/** The update of a save that starts a run; none for what is not worth telling. */
async function startRun(
	{ changes, list, live, now, session, userId }: NewsSave,
	from: Live = live
): Promise<VersionNews> {
	const diffs = worthTelling(list, balanceDiffs(list, from.changes, changes));
	if (diffs.length === 0) {
		return { newsFrom: from.number, newsId: null };
	}
	const _id = new mongoose.Types.ObjectId();
	const text = textOf(balanceNews(list, diffs));
	const slug = await freeSlug(text.title, now);
	await UpdateEntryModel.create(
		[
			{
				...text,
				_id,
				createdBy: userId,
				date: now,
				game: { endsAt: new Date(now.getTime() + IN_GAME_MS), startsAt: now },
				slug,
				source: { id: String(_id), kind: "titan", url: updatePath(slug) },
				type: "update",
			},
		],
		{ session }
	);
	return { newsFrom: from.number, newsId: _id };
}

/** Writes, changes or takes back the update players read about a save. */
export async function tellVersion(save: NewsSave): Promise<VersionNews> {
	const run = await openRun(save);
	if (!run) {
		return startRun(save);
	}
	const { before, newsFrom, newsId } = run;
	if (!newsId) {
		return startRun(save, { changes: before, number: newsFrom });
	}
	const { changes, list, now, session } = save;
	const diffs = worthTelling(list, balanceDiffs(list, before, changes));
	if (diffs.length === 0) {
		await UpdateEntryModel.updateOne(
			{ _id: newsId },
			{ $set: { hidden: true } },
			{ session }
		);
		return { newsFrom, newsId };
	}
	// One that staff changed, hid or deleted is theirs: the save gets its own.
	const { matchedCount } = await UpdateEntryModel.updateOne(
		{ _id: newsId, staffEditedAt: null },
		{
			$set: {
				...textOf(balanceNews(list, diffs)),
				"game.endsAt": new Date(now.getTime() + IN_GAME_MS),
				hidden: false,
			},
		},
		{ runValidators: true, session }
	);
	return matchedCount > 0 ? { newsFrom, newsId } : startRun(save);
}
