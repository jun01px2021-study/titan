// Weapon changes players suggest and vote on (#1706). A vote runs for a set
// time; one that passes waits for staff, and only an accept makes it a version
// of the list (./lists.ts). Pure, with the rules both sides use.
import type { PageResult } from "../pagination";
import type { Author } from "../workshop";
import type { SetVoteResult, VoteValue } from "../workshop-social";
import {
	type AttributeDiff,
	attributeDiffs,
	isChanged,
	plainValue,
} from "./changes";
import type { BalanceAttribute, BalanceChange, BalanceListId } from "./lists";

/** How long players can vote. */
export const BALANCE_VOTE_DAYS = 7;
/** Votes for and against together, at least. */
export const BALANCE_VOTES_MIN = 10;
/** Percent of the votes that must be for it. */
export const BALANCE_PASS_SHARE = 60;
/** Suggestions one player can have open to votes at a time. */
export const BALANCE_OPEN_MAX = 3;
/** The same with Titan+; staff have no limit. */
export const BALANCE_OPEN_MAX_PLUS = 10;
/** How long after posting it a player can change their suggestion. */
export const BALANCE_EDIT_HOURS = 24;
export const BALANCE_REASON_MAX = 300;
export const BALANCE_SUGGESTIONS_PAGE = 20;

export const BALANCE_SUGGESTION_STATUSES = [
	"open",
	"passed",
	"failed",
	"accepted",
	"declined",
	"withdrawn",
] as const;
export type BalanceSuggestionStatus =
	(typeof BALANCE_SUGGESTION_STATUSES)[number];

/** The tabs of the list: `decided` is everything that is over. */
export const BALANCE_SUGGESTION_VIEWS = ["open", "passed", "decided"] as const;
export type BalanceSuggestionView = (typeof BALANCE_SUGGESTION_VIEWS)[number];
export const BALANCE_SUGGESTION_SORTS = ["new", "votes"] as const;
export type BalanceSuggestionSort = (typeof BALANCE_SUGGESTION_SORTS)[number];

/** A suggestion as it was before its last edit. */
export interface BalanceSuggestionEdit {
	after: BalanceAttribute[];
	at: string;
	before: BalanceAttribute[];
	reason: string;
}

export interface BalanceSuggestion {
	/** What staff put in the list instead; null when it went in as suggested. */
	accepted: BalanceAttribute[] | null;
	after: BalanceAttribute[];
	author: Author;
	/** The weapon as it was when the player suggested the change. */
	before: BalanceAttribute[];
	closesAt: string;
	createdAt: string;
	decidedAt: string | null;
	downvotes: number;
	/** Until when its creator can change it. */
	editableUntil: string;
	/** What the last edit replaced; null when it was never edited. */
	edited: BalanceSuggestionEdit | null;
	id: string;
	list: BalanceListId;
	myVote: VoteValue;
	/** What staff said about it. */
	note: string;
	reason: string;
	status: BalanceSuggestionStatus;
	upvotes: number;
	/** The version of the list it became. */
	version: number | null;
	weapon: { id: string; name: string };
}

/** `GET /api/balance/:list/suggestions` */
export type BalanceSuggestionPage = PageResult<BalanceSuggestion>;

/** `GET /api/balance/:list` */
export interface BalanceLive {
	/** Weapons that differ from the file. */
	changes: BalanceChange[];
	/** The votes that run now, newest first, and the weapon of each. */
	open: { id: string; weapon: string }[];
	/** 0 is the file. */
	version: number;
	/** Weapons that differ from the file since players voted for it. */
	voted: string[];
}

/** `GET /api/balance/places`: how many more suggestions you can open. */
export interface BalancePlaces {
	/** null: no limit. */
	max: number | null;
	open: number;
}

/** Suggestions that can still be opened; null: as many as you like. */
export const placesLeft = ({ max, open }: BalancePlaces): number | null =>
	max === null ? null : Math.max(0, max - open);

/** How many suggestions somebody can have open at a time; null: no limit. */
export function openLimit(who: {
	plus: boolean;
	staff: boolean;
}): number | null {
	if (who.staff) {
		return null;
	}
	return who.plus ? BALANCE_OPEN_MAX_PLUS : BALANCE_OPEN_MAX;
}

/** Whether its creator can change it now. */
export const isEditable = (
	{
		editableUntil,
		status,
	}: Pick<BalanceSuggestion, "editableUntil" | "status">,
	now: number = Date.now()
): boolean => status === "open" && now < Date.parse(editableUntil);

/** `PUT /api/balance/suggestions/:id/vote` */
export type BalanceVoteResult = SetVoteResult;

/** The attributes a suggestion changes, without the ones that stay. */
export const suggestedChanges = (
	before: readonly BalanceAttribute[],
	after: readonly BalanceAttribute[]
): AttributeDiff[] => attributeDiffs(before, after).filter(isChanged);

/**
 * The same for two suggestions that do the same to the same weapon, whatever
 * else changed on it between them.
 */
export const suggestionKey = (
	weaponId: string,
	before: readonly BalanceAttribute[],
	after: readonly BalanceAttribute[]
): string =>
	[
		weaponId,
		...suggestedChanges(before, after)
			.map(
				({ after: value, name }) =>
					`${name.toLowerCase()}=${value === null ? "" : plainValue({ name, value })}`
			)
			.sort(),
	].join("|");

/**
 * The weapon as it is now with only the suggested change in it: what others
 * changed on it since stays.
 */
export function withSuggestion(
	before: readonly BalanceAttribute[],
	after: readonly BalanceAttribute[],
	now: readonly BalanceAttribute[]
): BalanceAttribute[] {
	let next = [...now];
	for (const { after: value, name } of suggestedChanges(before, after)) {
		const isIt = (row: BalanceAttribute) =>
			row.name.toLowerCase() === name.toLowerCase();
		if (value === null) {
			next = next.filter((row) => !isIt(row));
		} else if (next.some(isIt)) {
			next = next.map((row) => (isIt(row) ? { ...row, value } : row));
		} else {
			next = [...next, { name, value }];
		}
	}
	return next;
}

/** Whether a vote that is over goes on to staff. */
export function votePasses(upvotes: number, downvotes: number): boolean {
	const votes = upvotes + downvotes;
	return (
		votes >= BALANCE_VOTES_MIN && upvotes * 100 >= votes * BALANCE_PASS_SHARE
	);
}
