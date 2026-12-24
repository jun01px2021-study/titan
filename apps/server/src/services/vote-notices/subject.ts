// What the `vote-notices` job (./run.ts) has to know about something players
// can vote on. Each kind has a file that finds its subject: ./votes.ts and
// ./forum-polls.ts. Another kind needs such a file, its name in
// VOTE_NOTICE_KINDS and a line in ./run.ts, and calls `announceLater` where
// it is made.
import type { mongoose } from "@hype/db";
import { quote } from "../forum/notify";
import { percentOf } from "../workshop/vote-rules";

export type ObjectId = mongoose.Types.ObjectId;

/** Players read, and told in one transaction, at a time. */
export const NOTICE_PAGE = 1000;

/** The longest option name in a result. */
const OPTION_MAX = 60;

export interface NoticePage {
	/** The page after this one starts here; null when this is the last. */
	next: ObjectId | null;
	/** In the order of their ids. */
	userIds: ObjectId[];
}

/** Writes one notification for each of these players. */
export type Tell = (
	to: ObjectId[],
	session: mongoose.ClientSession
) => Promise<void>;

export interface NoticeSubject {
	/** Who may hear that it opened, after the player `after`. */
	audience: (after: ObjectId | null) => Promise<NoticePage>;
	authorId: ObjectId;
	/** The author closed it or was told already, so gets no result. */
	authorKnows: boolean;
	/** Nobody can vote any more. */
	closed: boolean;
	/** False when it stays open for good: no result will follow. */
	ends: boolean;
	/** Picked by staff: told also when its author had one announced today. */
	featured: boolean;
	opened: () => Promise<Tell>;
	result: () => Promise<Tell>;
	/** Who voted, after the player `after`. */
	voters: (after: ObjectId | null) => Promise<NoticePage>;
}

/** The subject as it is now; null when it was deleted. */
export type FindSubject = (
	id: ObjectId,
	now: Date
) => Promise<NoticeSubject | null>;

/** A page of at most NOTICE_PAGE players read in the order of their ids. */
export const pageOf = (userIds: ObjectId[]): NoticePage => ({
	next: userIds.length < NOTICE_PAGE ? null : (userIds.at(-1) ?? null),
	userIds,
});

/** The filter for players after `after`, on a path that holds their id. */
export const idsAfter = (after: ObjectId | null) =>
	after ? { $gt: after } : { $type: "objectId" as const };

/** "Dustbowl won with 62% of the votes", for the notification of a result. */
export function resultLine(
	options: readonly { name: string; votes: number }[],
	total: number
): string {
	const best = Math.max(0, ...options.map((option) => option.votes));
	const [winner, ...level] = options.filter((option) => option.votes === best);
	if (!winner || best === 0) {
		return "The vote has ended";
	}
	const share = Math.round(percentOf(best, total));
	return level.length > 0
		? `A tie between ${level.length + 1} options with ${share}% each`
		: `${quote(winner.name, OPTION_MAX)} won with ${share}% of the votes`;
}
