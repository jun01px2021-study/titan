// Awards (#172): a player pays gems to put an award on someone else's activity
// post. The gems are spent, the author gets none. The award, the charge and
// the author's notification are one transaction. Forum threads take the same
// awards by their own rules (../forum/awards).
import { type AwardId, awardOf } from "@hype/contracts/awards";
import type {
	AwardGiversPage,
	AwardsResponse,
} from "@hype/contracts/post-extras";
import {
	type AwardTarget,
	ContentAwardModel,
	DELETED,
	mongoose,
	PostModel,
	WITH_GUESTBOOK,
	WITH_GUILD_ONLY,
} from "@hype/db";
import { createdIsoOf } from "@hype/db/lib/created-at";
import { cursorFilter, cursorPage } from "@hype/db/lib/pagination";
import { withTransaction } from "@hype/db/lib/tx";
import { debit } from "@hype/db/lib/wallet";

import { guildPostAudience, inAudience } from "../guilds/post-access";
import { type AuthorSummary, loadAuthors } from "./authors";
import { awardCountsOf, takesAwards } from "./award-counts";
import { assertNotBlocked, blockedEitherWay } from "./block-checks";
import { contentPlainSource } from "./content-text";
import { SocialError, socialForbidden, socialNotFound } from "./errors";
import { notify, snippet } from "./notify";
import type { Viewer } from "./viewer";
import { getVisiblePost } from "./visible-post";

type ObjectId = mongoose.Types.ObjectId;
type ClientSession = mongoose.ClientSession;

/** The award and the price the player was shown. */
export interface AwardOffer {
	award: AwardId;
	gems: number;
}

/** What the ledger row of an award links to. */
const REF_TYPE: Record<AwardTarget, string> = {
	post: "Post",
	thread: "ForumThread",
};

/** "gave your post the Helpful award", and the start of its text if it has any. */
export function gaveAward(
	giver: string,
	what: AwardTarget,
	award: AwardId,
	quote: string
): string {
	const base = `${giver} gave your ${what} the ${awardOf(award)?.name} award`;
	return quote ? `${base}: "${quote}"` : `${base}.`;
}

/**
 * Pays for one award and puts it on the target, or does neither. `check` runs
 * first inside the transaction and throws when the target is gone by now;
 * `tell` notifies the author.
 */
export async function giveAward(
	giverId: string,
	target: { id: ObjectId; type: AwardTarget },
	{ award, gems }: AwardOffer,
	steps: {
		check: (session: ClientSession) => Promise<unknown>;
		tell: (session: ClientSession) => Promise<unknown>;
	}
): Promise<AwardsResponse> {
	if (awardOf(award)?.gems !== gems) {
		throw new SocialError(
			409,
			"PRICE_CHANGED",
			"The price has changed. Reload the page and try again."
		);
	}
	await withTransaction(async (session) => {
		await steps.check(session);
		await ContentAwardModel.create(
			[
				{
					award,
					gems,
					targetId: target.id,
					targetType: target.type,
					userId: new mongoose.Types.ObjectId(giverId),
				},
			],
			{ session }
		);
		await debit(giverId, "gems", gems, {
			reason: "social.award",
			ref: { id: target.id, type: REF_TYPE[target.type] },
			session,
		});
		await steps.tell(session);
	});
	return { awards: await awardCountsOf(target.id) };
}

/** POST /api/social/posts/:id/awards { award, gems }. */
export async function awardPost(
	viewer: Viewer,
	postId: string,
	offer: AwardOffer
): Promise<AwardsResponse> {
	const post = await getVisiblePost(postId, viewer, "write");
	const { authorId } = post;
	if (!(authorId && takesAwards(post))) {
		throw socialForbidden("This post can't get awards.");
	}
	if (String(authorId) === viewer.id) {
		throw socialForbidden("You can't give awards to your own post.");
	}
	await assertNotBlocked(viewer.id, authorId);
	// An author who left the guild can't open its members-only post any more.
	const reachable = inAudience(await guildPostAudience(post), authorId);
	return giveAward(viewer.id, { id: post._id, type: "post" }, offer, {
		check: async (session) => {
			const still = await PostModel.findOne(
				{ _id: post._id, deleted: DELETED.visible },
				"_id",
				{ session, ...WITH_GUILD_ONLY, ...WITH_GUESTBOOK }
			).lean();
			if (!still) {
				throw socialNotFound("Post not found");
			}
		},
		tell: async (session) => {
			if (reachable) {
				await notify(
					[
						{
							message: gaveAward(
								viewer.name,
								"post",
								offer.award,
								snippet(contentPlainSource(post).trim())
							),
							payload: {
								href: `/activity/${postId}`,
								postId,
								targetId: postId,
							},
							recipientId: authorId,
							senderId: viewer.id,
							title: "New Award",
							type: "social.award",
						},
					],
					session
				);
			}
		},
	});
}

interface AwardRow {
	_id: ObjectId;
	award: AwardId;
	createdAt: Date;
	userId: ObjectId;
}

/**
 * Who gave a post or a thread its awards, newest first, one row for each.
 * Players blocked either way and deleted accounts are left out, as in the
 * Likes list.
 */
export async function listAwardGivers(
	targetId: ObjectId,
	page: { cursor?: string; limit: number },
	viewerId: string | undefined
): Promise<AwardGiversPage<AuthorSummary>> {
	const docs = await ContentAwardModel.find({
		targetId,
		...cursorFilter(page.cursor, "createdAt", -1),
	})
		.sort({ createdAt: -1, _id: -1 })
		.limit(page.limit + 1)
		.lean<AwardRow[]>();
	const rows = cursorPage(docs, page.limit, (d) => ({
		id: d._id,
		v: d.createdAt,
	}));
	const ids = rows.items.map((row) => row.userId);
	const [cards, blocked] = await Promise.all([
		loadAuthors(ids),
		blockedEitherWay(viewerId, ids),
	]);
	const items = rows.items.flatMap((row) => {
		const id = String(row.userId);
		const player = cards.get(id);
		return player && !blocked.has(id)
			? [
					{
						award: row.award,
						givenAt: createdIsoOf(row),
						id: String(row._id),
						player,
					},
				]
			: [];
	});
	return { items, nextCursor: rows.nextCursor };
}

/** GET /api/social/posts/:id/awards: for everyone who can read the post. */
export async function listPostAwards(
	postId: string,
	page: { cursor?: string; limit: number },
	viewer: Viewer | null
): Promise<AwardGiversPage<AuthorSummary>> {
	const post = await getVisiblePost(postId, viewer);
	return listAwardGivers(post._id, page, viewer?.id);
}
