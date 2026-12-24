// What a player can do with their own suggestion while its vote runs
// (titantf/titan#1825): change it in the first 24 hours, which starts the vote
// again, or take it back at any time.
import { sameAttributes } from "@hype/contracts/balance/changes";
import { type BalanceAttribute, listItem } from "@hype/contracts/balance/lists";
import {
	BALANCE_EDIT_HOURS,
	type BalanceSuggestion,
} from "@hype/contracts/balance/suggestions";
import {
	BalanceSuggestionModel,
	BalanceVoteModel,
	type mongoose,
} from "@hype/db";
import { isDuplicateKeyError } from "@hype/db/lib/errors";
import { withTransaction } from "@hype/db/lib/tx";

import { HttpError } from "../../lib/errors";
import { type Actor, notifyUser } from "../workshop/common";
import { SOCIAL_TX_RETRIES } from "../workshop/social-tx";
import {
	BALANCE_VOTE_OVER,
	checkedChange,
	editEnd,
	noSuggestion,
	type SuggestionDoc,
	suggestedAlready,
	suggestionDetail,
	voteEnd,
	weaponName,
} from "./suggestions";
import { BALANCE_SAME } from "./versions";

type Session = mongoose.ClientSession;

export const BALANCE_NOT_YOURS = {
	code: "BALANCE_NOT_YOURS",
	description: "Only its creator can do this with a suggestion",
	status: 403,
};
export const BALANCE_EDIT_OVER = {
	code: "BALANCE_EDIT_OVER",
	description: `A suggestion can be changed for ${BALANCE_EDIT_HOURS} hours after it was posted`,
	status: 409,
};

const voteOver = () =>
	new HttpError(
		409,
		BALANCE_VOTE_OVER.code,
		"The vote on this suggestion is over."
	);

const editOver = () =>
	new HttpError(
		409,
		BALANCE_EDIT_OVER.code,
		`You can change a suggestion for ${BALANCE_EDIT_HOURS} hours after you posted it. You can still take it back.`
	);

/** The actor's own suggestion, not decided yet. */
async function ownOpen(actor: Actor, id: string): Promise<SuggestionDoc> {
	const doc = await BalanceSuggestionModel.findById(id).lean<SuggestionDoc>();
	if (!doc) {
		throw noSuggestion();
	}
	if (String(doc.userId) !== actor.id) {
		throw new HttpError(
			403,
			BALANCE_NOT_YOURS.code,
			"This is not your suggestion."
		);
	}
	if (doc.status !== "open") {
		throw voteOver();
	}
	return doc;
}

/** Clears the votes and tells everybody who had voted. */
async function clearVotes(doc: SuggestionDoc, session: Session) {
	const votes = await BalanceVoteModel.find({ suggestionId: doc._id })
		.select("userId")
		.session(session)
		.lean<{ userId: mongoose.Types.ObjectId }[]>();
	await BalanceVoteModel.deleteMany({ suggestionId: doc._id }, { session });
	for (const { userId } of votes) {
		// biome-ignore lint/performance/noAwaitInLoops: writes of one transaction run one at a time
		await notifyUser(
			userId,
			{
				message: `${weaponName(doc)}: its creator changed the suggestion, so your vote was cleared. Look at it and vote again.`,
				payload: { href: `/workshop/balance/${String(doc._id)}` },
				title: `A ${listItem(doc.list)} change you voted on was edited`,
				type: "balance.suggestion",
			},
			session
		);
	}
}

/** Puts other values or another reason in it; the vote starts again. */
export async function editSuggestion(
	actor: Actor,
	id: string,
	input: { attributes: BalanceAttribute[]; base: number; reason: string }
): Promise<BalanceSuggestion> {
	const own = await ownOpen(actor, id);
	if (editEnd(own).getTime() <= Date.now()) {
		throw editOver();
	}
	const { attributes, base, reason } = input;
	const { after, before, openKey } = await checkedChange(own.list, {
		attributes,
		base,
		id: own.weaponId,
	});
	if (
		reason === own.reason &&
		sameAttributes(after, own.after) &&
		sameAttributes(before, own.before)
	) {
		throw new HttpError(409, BALANCE_SAME.code, "Nothing is changed yet.");
	}
	try {
		await withTransaction(
			async (session) => {
				const now = new Date();
				// Again inside the step: a vote or a decline in between runs it anew.
				const old = await BalanceSuggestionModel.findOne({
					_id: own._id,
					closesAt: { $gt: now },
					status: "open",
				})
					.session(session)
					.lean<SuggestionDoc>();
				if (!old) {
					throw voteOver();
				}
				await BalanceSuggestionModel.updateOne(
					{ _id: old._id },
					{
						$set: {
							after,
							before,
							closesAt: voteEnd(now),
							downvotes: 0,
							edited: {
								after: old.after,
								at: now,
								before: old.before,
								reason: old.reason,
							},
							openKey,
							reason,
							upvotes: 0,
						},
					},
					{ session }
				);
				await clearVotes(old, session);
			},
			{ maxRetries: SOCIAL_TX_RETRIES }
		);
	} catch (error) {
		if (!isDuplicateKeyError(error)) {
			throw error;
		}
		throw await suggestedAlready(own.list, openKey);
	}
	return suggestionDetail(id, actor);
}

/** Takes it off the vote, which frees its place. Its votes and comments stay. */
export async function withdrawSuggestion(
	actor: Actor,
	id: string
): Promise<BalanceSuggestion> {
	const { _id } = await ownOpen(actor, id);
	const { modifiedCount } = await BalanceSuggestionModel.updateOne(
		{ _id, status: "open" },
		{
			$set: { decidedAt: new Date(), status: "withdrawn" },
			$unset: { openKey: 1 },
		}
	);
	if (modifiedCount === 0) {
		throw voteOver();
	}
	return suggestionDetail(id, actor);
}
