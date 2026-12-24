// What becomes of a suggested weapon change (titantf/titan#1706): the job ends
// the votes that ran their time, then staff accept or decline the ones that
// passed. An accept saves the next version of the list in the same step.

import { attributesOf, sameAttributes } from "@hype/contracts/balance/changes";
import {
	type BalanceAttribute,
	type BalanceListDetail,
	listItem,
} from "@hype/contracts/balance/lists";
import {
	type BalanceSuggestion,
	votePasses,
	withSuggestion,
} from "@hype/contracts/balance/suggestions";
import { BalanceSuggestionModel, type mongoose } from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";

import { HttpError, notFound } from "../../lib/errors";
import { type Actor, notifyUser, toObjectId } from "../workshop/common";
import {
	type SuggestionDoc,
	suggestionDetail,
	weaponName,
} from "./suggestions";
import { addVersion, applyEdits, type LogBalance } from "./versions";

type Session = mongoose.ClientSession;

export const BALANCE_DECIDED = {
	code: "BALANCE_DECIDED",
	description: "The suggestion does not wait for this any more",
	status: 409,
};

/** Votes one run of the job ends; the next run takes the rest. */
const CLOSE_BATCH = 200;

const tellAuthor = (
	doc: SuggestionDoc,
	title: string,
	message: string,
	session: Session
) =>
	notifyUser(
		doc.userId,
		{
			message,
			payload: { href: `/workshop/balance/${String(doc._id)}` },
			title,
			type: "balance.suggestion",
		},
		session
	);

/** Ends one vote; false when a run at the same moment did it already. */
const closeVote = (doc: SuggestionDoc): Promise<boolean> =>
	withTransaction(async (session) => {
		const passed = votePasses(doc.upvotes, doc.downvotes);
		const { modifiedCount } = await BalanceSuggestionModel.updateOne(
			// The numbers it was decided on: a vote in between waits for the next run.
			{
				_id: doc._id,
				downvotes: doc.downvotes,
				status: "open",
				upvotes: doc.upvotes,
			},
			passed
				? { $set: { status: "passed" } }
				: {
						$set: { decidedAt: new Date(), status: "failed" },
						$unset: { openKey: 1 },
					},
			{ session }
		);
		if (modifiedCount === 0) {
			return false;
		}
		const votes = `${doc.upvotes} for, ${doc.downvotes} against`;
		const weapon = weaponName(doc);
		await (passed
			? tellAuthor(
					doc,
					`Your ${listItem(doc.list)} change passed the vote`,
					`${weapon}: ${votes}. Staff look at it next.`,
					session
				)
			: tellAuthor(
					doc,
					`Your ${listItem(doc.list)} change did not pass the vote`,
					`${weapon}: ${votes}.`,
					session
				));
		return true;
	});

/** Ends the votes whose time is over. */
export async function closeBalanceVotes(
	signal?: AbortSignal
): Promise<{ closed: number }> {
	const due = await BalanceSuggestionModel.find({
		closesAt: { $lte: new Date() },
		status: "open",
	})
		.sort({ closesAt: 1 })
		.limit(CLOSE_BATCH)
		.lean<SuggestionDoc[]>();
	let closed = 0;
	for (const doc of due) {
		if (signal?.aborted) {
			break;
		}
		// biome-ignore lint/performance/noAwaitInLoops: one transaction at a time
		closed += (await closeVote(doc)) ? 1 : 0;
	}
	return { closed };
}

/** Suggestions that wait for a staff decision. */
export const countPassedSuggestions = async (): Promise<number> =>
	await BalanceSuggestionModel.countDocuments({ status: "passed" });

const decidedMeanwhile = () =>
	new HttpError(
		409,
		BALANCE_DECIDED.code,
		"This suggestion does not wait for a decision any more. Load the page again."
	);

async function findSuggestion(id: string): Promise<SuggestionDoc> {
	const doc = await BalanceSuggestionModel.findById(id).lean<SuggestionDoc>();
	if (!doc) {
		throw notFound("There is no such suggestion");
	}
	return doc;
}

/**
 * Puts a voted change in the list, as suggested or with the attributes staff
 * set. As suggested, only the voted change goes in: whatever else changed on
 * the weapon since stays.
 */
export async function acceptSuggestion({
	attributes,
	base,
	id,
	log,
	note,
	staff,
}: {
	/** The whole weapon as staff want it; left out: as suggested. */
	attributes?: BalanceAttribute[];
	/** The version staff looked at. */
	base: number;
	id: string;
	log: LogBalance;
	note: string;
	staff: Actor;
}): Promise<BalanceListDetail> {
	const { list } = await findSuggestion(id);
	return addVersion(
		{ base, list, log, note, userId: staff.id },
		async (live, session) => {
			const doc = await BalanceSuggestionModel.findOne({
				_id: id,
				status: "passed",
			})
				.session(session)
				.lean<SuggestionDoc>();
			if (!doc) {
				throw decidedMeanwhile();
			}
			const now = attributesOf(list, live, doc.weaponId) ?? [];
			const voted = withSuggestion(doc.before, doc.after, now);
			const changes = applyEdits(
				list,
				live,
				[{ attributes: attributes ?? voted, id: doc.weaponId }],
				// What players read about a ban: from staff, else from who suggested it.
				note || doc.reason
			);
			const result = attributesOf(list, changes, doc.weaponId) ?? [];
			const { modifiedCount } = await BalanceSuggestionModel.updateOne(
				{ _id: doc._id, status: "passed" },
				{
					$set: {
						...(sameAttributes(result, voted) ? {} : { accepted: result }),
						decidedAt: new Date(),
						decidedBy: toObjectId(staff.id),
						note,
						status: "accepted",
						version: base + 1,
					},
					$unset: { openKey: 1 },
				},
				{ session }
			);
			if (modifiedCount === 0) {
				throw decidedMeanwhile();
			}
			await tellAuthor(
				doc,
				`Your ${listItem(list)} change is accepted`,
				`${weaponName(doc)}: servers load it at their next map change.`,
				session
			);
			return { changes, restored: null, source: "vote" };
		}
	);
}

/** Says no to a change that passed, or takes an open one off the site. */
export async function declineSuggestion({
	id,
	log,
	reason,
	staff,
}: {
	id: string;
	log: LogBalance;
	reason: string;
	staff: Actor;
}): Promise<BalanceSuggestion> {
	const doc = await findSuggestion(id);
	await withTransaction(async (session) => {
		const { modifiedCount } = await BalanceSuggestionModel.updateOne(
			{ _id: doc._id, status: { $in: ["open", "passed"] } },
			{
				$set: {
					decidedAt: new Date(),
					decidedBy: toObjectId(staff.id),
					note: reason,
					status: "declined",
				},
				$unset: { openKey: 1 },
			},
			{ session }
		);
		if (modifiedCount === 0) {
			throw decidedMeanwhile();
		}
		const weapon = weaponName(doc);
		await tellAuthor(
			doc,
			`Your ${listItem(doc.list)} change was declined`,
			`${weapon}: ${reason}`,
			session
		);
		await log(
			`declined a suggested ${doc.list} change, ${weapon}: ${reason}`,
			session
		);
	});
	return suggestionDetail(id, staff);
}
