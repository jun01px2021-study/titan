// Polls, wherever they are: under a forum thread (./polls) or an activity post
// (../social/post-polls). One place creates, reads and votes, so both have the
// same rules: the end is enforced, the option must belong to the poll, and one
// vote per user is a unique index.
import type { PollView } from "@hype/contracts/forum";
import {
	type Poll,
	PollModel,
	type PollOption,
	PollOptionModel,
	PollVoteModel,
} from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";
import { ForumError, isDuplicateKey } from "./errors";
import { type ClientSession, type ObjectId, Types } from "./mongo";

type PollDoc = Poll & { _id: ObjectId };
type OptionDoc = PollOption & { _id: ObjectId };

/** What a writer sends (../../routes/poll-schema checks it). */
export interface PollInput {
	/** Seconds until it ends; 0 = never. */
	length: number;
	options: string[];
	question: string;
}

/** Creates a poll inside the transaction of the thread or post it is under. */
export async function createPoll(
	input: PollInput,
	owner: {
		createdAt: Date;
		steamId: string;
		threadId?: ObjectId;
		userId: ObjectId;
	},
	session: ClientSession
): Promise<ObjectId> {
	const pollId = new Types.ObjectId();
	await PollModel.create(
		[
			{
				_id: pollId,
				...owner,
				length: input.length,
				question: input.question,
			},
		],
		{ session }
	);
	await PollOptionModel.insertMany(
		input.options.map((name, position) => ({ name, pollId, position })),
		{ session }
	);
	return pollId;
}

export function pollExpiresAt(poll: Pick<Poll, "createdAt" | "length">) {
	return poll.length > 0
		? new Date(new Date(poll.createdAt).getTime() + poll.length * 1000)
		: null;
}

export function isPollExpired(
	poll: Pick<Poll, "createdAt" | "length">,
	now = Date.now()
): boolean {
	const expiresAt = pollExpiresAt(poll);
	return expiresAt !== null && now > expiresAt.getTime();
}

/** Polls with their votes and the viewer's own, by poll id. */
export async function loadPollViews(
	pollIds: (ObjectId | string)[],
	viewerId?: string
): Promise<Map<string, PollView>> {
	if (pollIds.length === 0) {
		return new Map();
	}
	const ids = pollIds.map((id) => new Types.ObjectId(String(id)));
	const [polls, options, counts, mine] = await Promise.all([
		PollModel.find({ _id: { $in: ids } }).lean<PollDoc[]>(),
		PollOptionModel.find({ pollId: { $in: ids } })
			.sort({ position: 1, _id: 1 })
			.lean<OptionDoc[]>(),
		PollVoteModel.aggregate<{ _id: ObjectId; n: number }>([
			{ $match: { pollId: { $in: ids } } },
			{ $group: { _id: "$optionId", n: { $sum: 1 } } },
		]),
		viewerId && Types.ObjectId.isValid(viewerId)
			? PollVoteModel.find({
					pollId: { $in: ids },
					userId: new Types.ObjectId(viewerId),
				}).lean()
			: Promise.resolve([]),
	]);
	const votesOf = new Map(counts.map((c) => [String(c._id), c.n]));
	const myVotes = new Map(
		mine.map((vote) => [String(vote.pollId), String(vote.optionId)])
	);
	const optionsOf = Map.groupBy(options, (o) => String(o.pollId));
	return new Map(
		polls.map((poll) => {
			const id = String(poll._id);
			const views = (optionsOf.get(id) ?? []).map((o) => ({
				id: String(o._id),
				name: o.name,
				votes: votesOf.get(String(o._id)) ?? 0,
			}));
			return [
				id,
				{
					createdAt: new Date(poll.createdAt).toISOString(),
					expired: isPollExpired(poll),
					expiresAt: pollExpiresAt(poll)?.toISOString() ?? null,
					id,
					length: poll.length,
					myVote: myVotes.get(id) ?? null,
					options: views,
					question: poll.question,
					totalVotes: views.reduce((sum, o) => sum + o.votes, 0),
				},
			];
		})
	);
}

/**
 * Casts a player's one vote and answers with the poll. `pollOf` runs inside
 * the transaction: it checks the thread or post, writes what else a vote
 * changes there, and says which poll it is (none: 404 with `noPoll`).
 */
export async function castVote(
	viewerId: string,
	optionId: string,
	place: {
		noPoll: string;
		pollOf: (session: ClientSession) => Promise<ObjectId | null | undefined>;
	}
): Promise<PollView> {
	const badOption = () =>
		new ForumError(400, "INVALID_OPTION", "Invalid poll option.");
	const noPoll = () => new ForumError(404, "NO_POLL", place.noPoll);
	if (!Types.ObjectId.isValid(optionId)) {
		throw badOption();
	}
	const vote = {
		optionId: new Types.ObjectId(optionId),
		userId: new Types.ObjectId(viewerId),
	};
	const pollId = await withTransaction(async (session) => {
		const id = await place.pollOf(session);
		const poll = id
			? await PollModel.findById(id).session(session).lean<PollDoc>()
			: null;
		if (!poll) {
			throw noPoll();
		}
		if (isPollExpired(poll)) {
			throw new ForumError(400, "POLL_EXPIRED", "The poll has expired.");
		}
		const option = await PollOptionModel.exists({
			_id: vote.optionId,
			pollId: poll._id,
		}).session(session);
		if (!option) {
			throw badOption();
		}
		await PollVoteModel.create([{ ...vote, pollId: poll._id }], { session });
		return poll._id;
	}).catch((error: unknown) => {
		if (isDuplicateKey(error)) {
			// The unique (poll, user) index.
			throw new ForumError(409, "ALREADY_VOTED", "You already voted.");
		}
		throw error;
	});
	const views = await loadPollViews([pollId], viewerId);
	const view = views.get(String(pollId));
	if (!view) {
		throw noPoll();
	}
	return view;
}
