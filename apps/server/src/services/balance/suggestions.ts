// Weapon changes players suggest and vote on (titantf/titan#1706). Nothing
// here changes a list: a vote that passes waits for staff
// (./suggestion-decisions.ts), and only their accept makes a version.
import { baseWeapon } from "@hype/contracts/balance/base";
import { attributesOf } from "@hype/contracts/balance/changes";
import {
	type BalanceAttribute,
	type BalanceListId,
	listItem,
} from "@hype/contracts/balance/lists";
import {
	BALANCE_EDIT_HOURS,
	BALANCE_SUGGESTIONS_PAGE,
	BALANCE_VOTE_DAYS,
	type BalanceLive,
	type BalancePlaces,
	type BalanceSuggestion,
	type BalanceSuggestionPage,
	type BalanceSuggestionSort,
	type BalanceSuggestionStatus,
	type BalanceSuggestionView,
	type BalanceVoteResult,
	openLimit,
	placesLeft,
	suggestedChanges,
	suggestionKey,
} from "@hype/contracts/balance/suggestions";
import type { VoteValue } from "@hype/contracts/workshop-social";
import {
	BalanceSuggestionModel,
	BalanceVoteModel,
	type mongoose,
	ProfileModel,
} from "@hype/db";
import { isDuplicateKeyError } from "@hype/db/lib/errors";
import { pageResult } from "@hype/db/lib/pagination";
import { withTransaction } from "@hype/db/lib/tx";

import { HttpError, notFound } from "../../lib/errors";
import { isPlusActive } from "../core/badges";
import {
	type Actor,
	type AuthorView,
	authorOf,
	isModerator,
	loadAuthors,
	toObjectId,
} from "../workshop/common";
import { voteDelta, voteOfResponse } from "../workshop/social-rules";
import { retryOnDuplicate, SOCIAL_TX_RETRIES } from "../workshop/social-tx";
import {
	applyEdits,
	BALANCE_CHANGED,
	BALANCE_SAME,
	liveVersion,
} from "./versions";

type Id = mongoose.Types.ObjectId;

export const BALANCE_SUGGESTED = {
	code: "BALANCE_SUGGESTED",
	description: "Somebody suggested this change already (`details.id`)",
	status: 409,
};
export const BALANCE_OPEN_LIMIT = {
	code: "BALANCE_OPEN_LIMIT",
	description: "You have as many open suggestions as one player can have",
	status: 409,
};
export const BALANCE_OWN = {
	code: "BALANCE_OWN",
	description: "Nobody votes on their own suggestion",
	status: 403,
};
export const BALANCE_VOTE_OVER = {
	code: "BALANCE_VOTE_OVER",
	description: "The vote is over",
	status: 409,
};

const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;
/** When the vote of a suggestion posted or edited at `now` ends. */
export const voteEnd = (now: Date): Date =>
	new Date(now.getTime() + BALANCE_VOTE_DAYS * DAY_MS);
/** Until when its creator can change a suggestion. */
export const editEnd = ({ createdAt }: Pick<SuggestionDoc, "createdAt">) =>
	new Date(createdAt.getTime() + BALANCE_EDIT_HOURS * HOUR_MS);

export interface SuggestionDoc {
	_id: Id;
	accepted?: BalanceAttribute[] | null;
	after: BalanceAttribute[];
	before: BalanceAttribute[];
	closesAt: Date;
	createdAt: Date;
	decidedAt?: Date | null;
	downvotes: number;
	/** Missing on a suggestion from before edits. */
	edited?: {
		after: BalanceAttribute[];
		at: Date;
		before: BalanceAttribute[];
		reason: string;
	} | null;
	list: BalanceListId;
	note: string;
	reason: string;
	status: BalanceSuggestionStatus;
	upvotes: number;
	userId: Id;
	version?: number | null;
	weaponId: string;
}

export const weaponName = ({
	list,
	weaponId,
}: Pick<SuggestionDoc, "list" | "weaponId">): string =>
	baseWeapon(list, weaponId)?.name ?? weaponId;

/* ---------------------------------- reading --------------------------------- */

const STATUSES: Record<BalanceSuggestionView, BalanceSuggestionStatus[]> = {
	decided: ["accepted", "declined", "failed", "withdrawn"],
	open: ["open"],
	passed: ["passed"],
};

const toView = (
	doc: SuggestionDoc,
	author: AuthorView,
	myVote: VoteValue
): BalanceSuggestion => ({
	accepted: doc.accepted ?? null,
	after: doc.after,
	author,
	before: doc.before,
	closesAt: doc.closesAt.toISOString(),
	createdAt: doc.createdAt.toISOString(),
	decidedAt: doc.decidedAt?.toISOString() ?? null,
	downvotes: doc.downvotes,
	editableUntil: editEnd(doc).toISOString(),
	edited: doc.edited
		? {
				after: doc.edited.after,
				at: doc.edited.at.toISOString(),
				before: doc.edited.before,
				reason: doc.edited.reason,
			}
		: null,
	id: String(doc._id),
	list: doc.list,
	myVote,
	note: doc.note,
	reason: doc.reason,
	status: doc.status,
	upvotes: doc.upvotes,
	version: doc.version ?? null,
	weapon: { id: doc.weaponId, name: weaponName(doc) },
});

async function toViews(
	docs: readonly SuggestionDoc[],
	viewer: Actor | null
): Promise<BalanceSuggestion[]> {
	const [authors, votes] = await Promise.all([
		loadAuthors(docs.map((doc) => doc.userId)),
		viewer
			? BalanceVoteModel.find({
					suggestionId: { $in: docs.map((doc) => doc._id) },
					userId: toObjectId(viewer.id),
				}).lean<{ suggestionId: Id; up: boolean }[]>()
			: [],
	]);
	const mine = new Map(votes.map((v) => [String(v.suggestionId), v.up]));
	return docs.map((doc) =>
		toView(
			doc,
			authorOf(authors, doc.userId),
			voteOfResponse(mine.get(String(doc._id)))
		)
	);
}

export async function balanceLive(list: BalanceListId): Promise<BalanceLive> {
	const [{ changes, number }, open, accepted] = await Promise.all([
		liveVersion(list),
		BalanceSuggestionModel.find({ list, status: "open" })
			.sort({ _id: -1 })
			.select("weaponId")
			.lean<Pick<SuggestionDoc, "_id" | "weaponId">[]>(),
		BalanceSuggestionModel.distinct("weaponId", { list, status: "accepted" }),
	]);
	const byVote = new Set<string>(accepted);
	return {
		changes,
		open: open.map(({ _id, weaponId }) => ({
			id: String(_id),
			weapon: weaponId,
		})),
		version: number,
		voted: changes.map(({ id }) => id).filter((id) => byVote.has(id)),
	};
}

export async function listSuggestions(
	list: BalanceListId,
	query: {
		page: number;
		sort: BalanceSuggestionSort;
		view: BalanceSuggestionView;
		weapon?: string;
	},
	viewer: Actor | null
): Promise<BalanceSuggestionPage> {
	const { page, sort, view, weapon } = query;
	const filter = {
		list,
		status: { $in: STATUSES[view] },
		...(weapon ? { weaponId: weapon } : {}),
	};
	const [docs, total] = await Promise.all([
		BalanceSuggestionModel.find(filter)
			.sort(sort === "votes" ? { upvotes: -1, _id: -1 } : { _id: -1 })
			.skip((page - 1) * BALANCE_SUGGESTIONS_PAGE)
			.limit(BALANCE_SUGGESTIONS_PAGE)
			.lean<SuggestionDoc[]>(),
		BalanceSuggestionModel.countDocuments(filter),
	]);
	return pageResult(await toViews(docs, viewer), total, {
		limit: BALANCE_SUGGESTIONS_PAGE,
		page,
	});
}

export const noSuggestion = () => notFound("There is no such suggestion");

export async function suggestionDetail(
	id: string,
	viewer: Actor | null
): Promise<BalanceSuggestion> {
	const doc = await BalanceSuggestionModel.findById(id).lean<SuggestionDoc>();
	const [view] = doc ? await toViews([doc], viewer) : [];
	if (!view) {
		throw noSuggestion();
	}
	return view;
}

/* -------------------------------- suggesting -------------------------------- */

/** How many suggestions a player has open, and how many they can have. */
export async function suggestionPlaces(actor: Actor): Promise<BalancePlaces> {
	const userId = toObjectId(actor.id);
	const staff = isModerator(actor.role);
	const [open, profile] = await Promise.all([
		BalanceSuggestionModel.countDocuments({ status: "open", userId }),
		staff
			? null
			: ProfileModel.findOne({ userId }, { plusUntil: 1 }).lean<{
					plusUntil?: Date | null;
				}>(),
	]);
	return {
		max: openLimit({ plus: isPlusActive(profile?.plusUntil), staff }),
		open,
	};
}

/** The answer to a change somebody else suggested, with theirs. */
export async function suggestedAlready(list: BalanceListId, openKey: string) {
	const same = await BalanceSuggestionModel.findOne({ list, openKey })
		.select("_id")
		.lean();
	return new HttpError(
		409,
		BALANCE_SUGGESTED.code,
		"Somebody suggested this change already. Vote on theirs.",
		same ? { id: String(same._id) } : undefined
	);
}

/** A change of one weapon on the live version, checked like a staff change. */
export async function checkedChange(
	list: BalanceListId,
	input: {
		attributes: BalanceAttribute[];
		/** The version the player looked at. */
		base: number;
		id: string;
	}
) {
	const live = await liveVersion(list);
	if (live.number !== input.base) {
		throw new HttpError(
			409,
			BALANCE_CHANGED.code,
			`The ${listItem(list)}s changed while you were editing. Load the page again and check your change.`
		);
	}
	const { attributes, id } = input;
	const changes = applyEdits(list, live.changes, [{ attributes, id }]);
	const before = attributesOf(list, live.changes, id) ?? [];
	const after = attributesOf(list, changes, id) ?? [];
	if (suggestedChanges(before, after).length === 0) {
		throw new HttpError(
			409,
			BALANCE_SAME.code,
			`The ${listItem(list)} is like this already.`
		);
	}
	return { after, before, openKey: suggestionKey(id, before, after) };
}

/** The suggestion a player makes, open to votes at once. */
export async function createSuggestion(
	actor: Actor,
	list: BalanceListId,
	input: Parameters<typeof checkedChange>[1] & { reason: string }
): Promise<BalanceSuggestion> {
	const { after, before, openKey } = await checkedChange(list, input);
	const places = await suggestionPlaces(actor);
	if (placesLeft(places) === 0) {
		throw new HttpError(
			409,
			BALANCE_OPEN_LIMIT.code,
			`You can have ${places.max} suggestions open to votes at a time.`
		);
	}
	const now = new Date();
	try {
		const doc = await BalanceSuggestionModel.create({
			after,
			before,
			closesAt: voteEnd(now),
			createdAt: now,
			list,
			openKey,
			reason: input.reason,
			userId: toObjectId(actor.id),
			weaponId: input.id,
		});
		return await suggestionDetail(String(doc._id), actor);
	} catch (error) {
		if (!isDuplicateKeyError(error)) {
			throw error;
		}
		throw await suggestedAlready(list, openKey);
	}
}

/* ---------------------------------- voting ---------------------------------- */

/**
 * Sets the player's vote to `value` (1 for, -1 against, 0 none): the vote row
 * and the counters move together, and only while the vote runs.
 */
export async function voteOnSuggestion(
	actor: Actor,
	id: string,
	value: VoteValue
): Promise<BalanceVoteResult> {
	const userId = toObjectId(actor.id);
	const suggestionId = toObjectId(id);
	const { downvotes, upvotes } = await retryOnDuplicate(() =>
		withTransaction(
			async (session) => {
				const doc = await BalanceSuggestionModel.findById(suggestionId)
					.session(session)
					.lean<SuggestionDoc>();
				if (!doc) {
					throw noSuggestion();
				}
				if (String(doc.userId) === actor.id) {
					throw new HttpError(
						403,
						BALANCE_OWN.code,
						"You cannot vote on your own suggestion."
					);
				}
				const mine = await BalanceVoteModel.findOne({ suggestionId, userId })
					.session(session)
					.lean<{ up: boolean }>();
				const from = voteOfResponse(mine?.up);
				if (from === value) {
					return doc;
				}
				if (value === 0) {
					await BalanceVoteModel.deleteOne(
						{ suggestionId, userId },
						{ session }
					);
				} else {
					await BalanceVoteModel.updateOne(
						{ suggestionId, userId },
						{ $set: { createdAt: new Date(), up: value === 1 } },
						{ session, upsert: true }
					);
				}
				const { down, up } = voteDelta(from, value);
				const counted = await BalanceSuggestionModel.findOneAndUpdate(
					{ _id: suggestionId, closesAt: { $gt: new Date() }, status: "open" },
					{ $inc: { downvotes: down, upvotes: up } },
					{ returnDocument: "after", session }
				).lean<SuggestionDoc>();
				if (!counted) {
					throw new HttpError(
						409,
						BALANCE_VOTE_OVER.code,
						"The vote on this suggestion is over."
					);
				}
				return counted;
			},
			{ maxRetries: SOCIAL_TX_RETRIES }
		)
	);
	return { downvotes, myVote: value, score: upvotes - downvotes, upvotes };
}
