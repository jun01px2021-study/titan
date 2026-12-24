// Hourly care of the open ban reviews (job `ban-review-sweep`,
// jobs/pkg-admin.ts):
// - a case whose bans have all ended (ran out, or lifted in game) closes with
//   nothing to decide;
// - voters who have not voted after STAFF_VOTE_REMINDER_HOURS are reminded,
//   once;
// - a case still open after STAFF_VOTE_DUE_DAYS is escalated to root, once.
//   The ban stays as it is: a stalled vote never lifts a ban.
import {
	BAN_REVIEW_KIND_TEXT,
	type BanReviewKind,
} from "@hype/contracts/ban-reviews";
import { BanModel, BanReviewModel, type mongoose } from "@hype/db";
import { activeBanFilter } from "@hype/db/lib/bans";
import { withTransaction } from "@hype/db/lib/tx";
import { BAN_VOTE, voidOpenReview } from "./ban-review-cases";
import { reviewHref, tally, tallyText } from "./ban-review-notify";
import { careForVote, type OpenVote } from "./staff-vote";

interface OpenCase extends OpenVote {
	kind: BanReviewKind;
	playerName: string;
	steamId?: string | null;
	userId: mongoose.Types.ObjectId;
}

export interface SweepResult {
	ended: number;
	escalated: number;
	reminded: number;
}

const BATCH = 200;

export async function sweepBanReviews(now = new Date()): Promise<SweepResult> {
	const cases = await BanReviewModel.find({ status: "open" })
		.sort({ openedAt: 1 })
		.limit(BATCH)
		.lean<OpenCase[]>();
	const result: SweepResult = { ended: 0, escalated: 0, reminded: 0 };
	for (const doc of cases) {
		// biome-ignore lint/performance/noAwaitInLoops: one small transaction per case, in order
		const step = await sweepOne(doc, now);
		if (step) {
			result[step] += 1;
		}
	}
	return result;
}

async function sweepOne(
	doc: OpenCase,
	now: Date
): Promise<keyof SweepResult | null> {
	const stillBanned = doc.steamId
		? await BanModel.exists({
				...activeBanFilter(doc.steamId, now, "any"),
				createdAt: { $lte: doc.openedAt },
			})
		: null;
	if (!stillBanned) {
		await withTransaction(async (session) => {
			await voidOpenReview(
				doc.userId,
				"The ban ended before the vote finished.",
				now,
				session
			);
		});
		return "ended";
	}
	const what = `${BAN_REVIEW_KIND_TEXT[doc.kind]}: ${doc.playerName}`;
	const count = `${tallyText(tally(doc.votes))}, ${doc.required} needed`;
	const href = reviewHref(doc._id);
	return await careForVote(
		BAN_VOTE,
		doc,
		{
			overdue: () => ({
				href,
				message: `${what}. The vote is overdue (${count}). The ban stays until it is decided: decide it or ask staff to vote.`,
				title: "Ban review overdue",
			}),
			reminder: () => ({
				href,
				message: `${what} is still waiting for your vote (${count}).`,
				title: "Your vote is still needed",
			}),
		},
		now
	);
}
