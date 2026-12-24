// The hook of everything players can vote on (#262). Kept free of the other
// services so the ones that make votes and polls can import it.
import { type mongoose, type VoteNoticeKind, VoteNoticeModel } from "@hype/db";

/**
 * Hands a new vote or poll to the `vote-notices` job (./run.ts), which tells
 * players about it and about its result. In the transaction that makes it, so
 * each has one row or does not exist.
 */
export async function announceLater(
	kind: VoteNoticeKind,
	subjectId: mongoose.Types.ObjectId,
	session: mongoose.ClientSession
): Promise<void> {
	await VoteNoticeModel.create([{ kind, subjectId }], { session });
}
