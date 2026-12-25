// Balance changes that wait for the staff vote (#1824): one a staff member
// makes in the editor, and other values for one players voted for. Both are
// kept as what they change, so the vote puts them in whatever is live by then
// and leaves the rest of each weapon alone.
import {
	attributeDiffs,
	attributesOf,
	balanceDiffs,
	diffText,
	isChanged,
} from "@hype/contracts/balance/changes";
import {
	BAN,
	type BalanceAttribute,
	type BalanceChange,
	type BalanceListId,
	LINE_TEXT,
	listTitle,
} from "@hype/contracts/balance/lists";
import { withSuggestion } from "@hype/contracts/balance/suggestions";
import type {
	WorkshopReviewDetail,
	WorkshopReviewLine,
} from "@hype/contracts/workshop-reviews";
import type { mongoose } from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";

import { HttpError } from "../../lib/errors";
import { openWorkshopReview } from "../workshop-reviews/store";
import { weaponNames } from "./news";
import { weaponName } from "./suggestions";
import {
	applyEdits,
	BALANCE_CHANGED,
	BALANCE_SAME,
	type LogBalance,
	liveVersion,
	saveBalance,
} from "./versions";

type Session = mongoose.ClientSession;

/** One weapon as it was when the change was made, and as it should be. */
export interface ProposedEdit {
	after: BalanceAttribute[];
	before: BalanceAttribute[];
	id: string;
}

export interface BalanceProposal {
	edits: ProposedEdit[];
	list: BalanceListId;
	/** Why; players read it for a banned weapon. */
	note: string;
}

/** What the vote puts in the list as it is now. */
export const editsNow = (
	{ edits, list }: Pick<BalanceProposal, "edits" | "list">,
	live: readonly BalanceChange[]
): BalanceChange[] =>
	edits.map(({ after, before, id }) => ({
		attributes: withSuggestion(
			before,
			after,
			attributesOf(list, live, id) ?? []
		),
		id,
	}));

/**
 * The edits of a request as a proposal, checked as if they were saved now.
 * Throws when somebody saved a newer version, one goes too far, or nothing
 * changes.
 */
export async function checkedProposal(input: {
	base: number;
	edits: readonly BalanceChange[];
	list: BalanceListId;
	note: string;
}): Promise<BalanceProposal> {
	const { base, edits, list, note } = input;
	const live = await liveVersion(list);
	if (live.number !== base) {
		throw new HttpError(
			409,
			BALANCE_CHANGED.code,
			"Somebody saved a newer version. Load the list again and check your change."
		);
	}
	const diffs = balanceDiffs(
		list,
		live.changes,
		applyEdits(list, live.changes, edits, note)
	);
	if (diffs.length === 0) {
		throw new HttpError(409, BALANCE_SAME.code, "This changes nothing.");
	}
	return {
		edits: diffs.map(({ after, before, id }) => ({ after, before, id })),
		list,
		note,
	};
}

/** POST /balance/:list: puts a staff member's change to the staff vote. */
export async function proposeBalance(
	staffId: string,
	input: Parameters<typeof checkedProposal>[0]
): Promise<{ reviewId: string }> {
	const proposal = await checkedProposal(input);
	const { list } = proposal;
	const names = weaponNames(
		proposal.edits.map(({ id }) => weaponName({ list, weaponId: id }))
	);
	const reviewId = await withTransaction((session) =>
		openWorkshopReview(
			{
				creatorId: staffId,
				kind: "balance",
				proposal,
				title: `${listTitle(list)}: ${names}`,
			},
			new Date(),
			session
		)
	);
	return { reviewId };
}

/** The staff vote accepted it, in the vote's transaction. */
export async function acceptBalance(
	proposal: BalanceProposal,
	creatorId: string,
	log: LogBalance,
	session: Session
): Promise<void> {
	const { list, note } = proposal;
	const live = await liveVersion(list, session);
	await saveBalance({
		edits: editsNow(proposal, live.changes),
		list,
		log,
		note,
		session,
		userId: creatorId,
	});
}

const attributeLines = (
	name: string,
	before: readonly BalanceAttribute[],
	after: readonly BalanceAttribute[]
): WorkshopReviewLine[] =>
	attributeDiffs(before, after)
		.filter(isChanged)
		.map((diff) =>
			diff.name === BAN.name || diff.name === LINE_TEXT
				? {
						before: diff.name === LINE_TEXT ? diff.before : null,
						label: name,
						value: diffText(diff),
					}
				: {
						before: diff.before ?? "none",
						label: `${name}: ${diff.name}`,
						value: diff.after ?? "removed",
					}
		);

/** What it changes, and why it can't go in as the list is now. */
export async function describeBalance(
	proposal: BalanceProposal,
	open: boolean
): Promise<Pick<WorkshopReviewDetail, "blocked" | "edits" | "lines">> {
	const { list, note } = proposal;
	const shown = (changes: readonly ProposedEdit[]) => {
		const edits = changes.map(({ after, before, id }) => ({
			after,
			before,
			id,
			name: weaponName({ list, weaponId: id }),
		}));
		return {
			edits,
			lines: edits.flatMap(({ after, before, name }) =>
				attributeLines(name, before, after)
			),
		};
	};
	if (!open) {
		return { blocked: null, ...shown(proposal.edits) };
	}
	const live = await liveVersion(list);
	const edits = editsNow(proposal, live.changes);
	let blocked: string | null = null;
	try {
		const next = applyEdits(list, live.changes, edits, note);
		if (balanceDiffs(list, live.changes, next).length === 0) {
			blocked = "The list has these values already.";
		}
	} catch (error) {
		if (!(error instanceof HttpError)) {
			throw error;
		}
		blocked = error.message;
	}
	return {
		blocked,
		...shown(
			edits.map(({ attributes, id }) => ({
				after: attributes,
				before: attributesOf(list, live.changes, id) ?? [],
				id,
			}))
		),
	};
}
