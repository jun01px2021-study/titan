// Polls in forum threads for the `vote-notices` job (#262). A new one is for
// who follows its author. Who watches the category, or was mentioned, heard
// about the thread when it was posted (../forum/category-watch.ts) and is
// left out: one notification per thread.
import {
	FORUM_DELETED,
	FollowModel,
	ForumThreadModel,
	NotificationModel,
	type Poll,
	PollModel,
	PollVoteModel,
} from "@hype/db";
import { authorOf, loadAuthors } from "../forum/authors";
import {
	type ForumNotificationInput,
	notifyForum,
	quote,
} from "../forum/notify";
import { isPollExpired } from "../forum/poll-store";
import { getPollView } from "../forum/polls";
import {
	type FindSubject,
	idsAfter,
	NOTICE_PAGE,
	type NoticePage,
	type ObjectId,
	pageOf,
	resultLine,
	type Tell,
} from "./subject";

type PollDoc = Poll & { _id: ObjectId };

/** Which of these players have a notification about the thread already. */
async function heardAbout(
	threadId: string,
	since: Date,
	userIds: ObjectId[]
): Promise<Set<string>> {
	const rows = await NotificationModel.find(
		{
			createdAt: { $gte: since },
			"payload.threadId": threadId,
			recipientId: { $in: userIds },
		},
		{ recipientId: 1 }
	).lean();
	return new Set(rows.map((row) => String(row.recipientId)));
}

async function votersOf(
	pollId: ObjectId,
	after: ObjectId | null
): Promise<NoticePage> {
	const rows = await PollVoteModel.find({ pollId, userId: idsAfter(after) })
		.select({ userId: 1 })
		.sort({ userId: 1 })
		.limit(NOTICE_PAGE)
		.lean();
	return pageOf(rows.map((row) => row.userId));
}

async function outcomeOf(pollId: ObjectId): Promise<string> {
	const view = await getPollView(pollId);
	return resultLine(view?.options ?? [], view?.totalVotes ?? 0);
}

export const findForumPoll: FindSubject = async (id, now) => {
	const poll = await PollModel.findById(id).lean<PollDoc>();
	const thread = poll?.threadId
		? await ForumThreadModel.findOne(
				{ _id: poll.threadId, deleted: FORUM_DELETED.none },
				{ authorId: 1 }
			).lean()
		: null;
	if (!(poll && thread)) {
		return null;
	}
	const { authorId } = thread;
	const threadId = String(thread._id);
	// Muted threads are left out there, as for everything of the forum.
	const tell =
		(
			text: Pick<
				ForumNotificationInput,
				"message" | "senderId" | "title" | "type"
			>
		): Tell =>
		(to, session) =>
			notifyForum(
				to.map((recipientId) => ({
					...text,
					push: false,
					recipientId,
					threadId,
				})),
				session
			);
	return {
		audience: async (after) => {
			const rows = await FollowModel.find({
				followeeId: authorId,
				followerId: idsAfter(after),
			})
				.select({ followerId: 1 })
				.sort({ followerId: 1 })
				.limit(NOTICE_PAGE)
				.lean();
			const page = pageOf(rows.map((row) => row.followerId));
			const heard = await heardAbout(threadId, poll.createdAt, page.userIds);
			return {
				...page,
				userIds: page.userIds.filter((userId) => !heard.has(String(userId))),
			};
		},
		authorId,
		authorKnows: false,
		closed: isPollExpired(poll, now.getTime()),
		ends: poll.length > 0,
		featured: false,
		opened: async () => {
			const author = authorOf(await loadAuthors([authorId]), authorId);
			return tell({
				message: `${author.name} posted a poll: "${quote(poll.question)}"`,
				senderId: authorId,
				title: "New Poll",
				type: "forum.poll.new",
			});
		},
		result: async () =>
			tell({
				message: `${await outcomeOf(id)}: "${quote(poll.question)}"`,
				title: "Poll results",
				type: "forum.poll.result",
			}),
		voters: (after) => votersOf(id, after),
	};
};
