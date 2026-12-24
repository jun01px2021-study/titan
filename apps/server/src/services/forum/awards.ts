// Awards on forum threads (#172). Paying and storing are those of the activity
// posts (../social/awards); a thread adds its own rules: archived and locked
// threads take none, as with reactions, and a muted thread tells nobody.
import type {
	AwardGiversPage,
	AwardsResponse,
} from "@hype/contracts/post-extras";
import type { AuthorSummary } from "../social/authors";
import {
	type AwardOffer,
	gaveAward,
	giveAward,
	listAwardGivers,
} from "../social/awards";
import { assertNotBlocked } from "../social/block-checks";
import { ForumError } from "./errors";
import { notifyForum, quote } from "./notify";
import { assertOpen } from "./reactions";
import { findThread } from "./shared";

const LOCKED = "This thread is locked. It can't get awards any more.";

/** POST /api/forum/threads/:id/awards { award, gems }. */
export async function awardThread(
	viewer: { id: string; name: string },
	param: string,
	offer: AwardOffer
): Promise<AwardsResponse> {
	const thread = await findThread(param);
	assertOpen(thread, LOCKED);
	if (String(thread.authorId) === viewer.id) {
		throw new ForumError(
			403,
			"FORBIDDEN",
			"You can't give awards to your own thread."
		);
	}
	await assertNotBlocked(viewer.id, thread.authorId);
	const id = thread._id;
	return giveAward(viewer.id, { id, type: "thread" }, offer, {
		check: async (session) =>
			assertOpen(await findThread(String(id), { session }), LOCKED),
		tell: (session) =>
			notifyForum(
				[
					{
						message: gaveAward(
							viewer.name,
							"thread",
							offer.award,
							quote(thread.title)
						),
						recipientId: thread.authorId,
						senderId: viewer.id,
						threadId: id,
						title: "New Award",
						type: "forum.award",
					},
				],
				session
			),
	});
}

/** GET /api/forum/threads/:id/awards: for everyone who can read the thread. */
export async function listThreadAwards(
	param: string,
	page: { cursor?: string; limit: number },
	viewerId: string | undefined
): Promise<AwardGiversPage<AuthorSummary>> {
	const thread = await findThread(param);
	return listAwardGivers(thread._id, page, viewerId);
}
