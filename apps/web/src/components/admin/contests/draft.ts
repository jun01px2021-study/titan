// What the art contest form holds while staff type (#404), and how it becomes
// the body the API takes.
import {
	CONTEST_TYPES,
	type ContestType,
	contestPhase,
} from "@hype/contracts/art-contests";
import type {
	Contest,
	ContestInput,
} from "@hype/contracts/art-contests-schemas";

import { toViewerInput } from "@/lib/utc";
import { viewerZone } from "@/lib/zone";
import { shiftInput, typedInstant } from "@/lib/zoned-input";

export interface ContestDraft {
	description: string;
	/** `datetime-local` value, in `zone`. */
	submissionsStartAt: string;
	title: string;
	type: ContestType;
	/** `datetime-local` value, in `zone`. */
	votingEndsAt: string;
	/** `datetime-local` value, in `zone`. */
	votingStartsAt: string;
	/** The zone the dates are typed in, fixed while the form is open. */
	zone: string;
}

type StoredDates = Pick<
	Contest,
	"submissionsStartAt" | "votingEndsAt" | "votingStartsAt"
>;

/**
 * The form of a new contest, or of `contest` when staff change one. Pictures
 * for a new one open now, so the "2 weeks after" buttons have a start.
 */
export function contestDraftOf(
	contest?: Contest,
	zone: string = viewerZone(),
	now: Date = new Date()
): ContestDraft {
	return {
		description: contest?.description ?? "",
		submissionsStartAt: toViewerInput(
			contest?.submissionsStartAt ?? now.toISOString(),
			zone
		),
		title: contest?.title ?? "",
		type: contest?.type ?? CONTEST_TYPES[0],
		votingEndsAt: toViewerInput(contest?.votingEndsAt, zone),
		votingStartsAt: toViewerInput(contest?.votingStartsAt, zone),
		zone,
	};
}

/**
 * The body to send; null while a date is missing. `stored` is the contest
 * being changed: a date staff did not touch is sent back as it was.
 */
export function contestInputOf(
	draft: ContestDraft,
	stored?: StoredDates
): ContestInput | null {
	const instant = (field: keyof StoredDates) =>
		typedInstant(draft[field], draft.zone, stored?.[field]);
	const submissionsStartAt = instant("submissionsStartAt");
	const votingStartsAt = instant("votingStartsAt");
	const votingEndsAt = instant("votingEndsAt");
	if (!(submissionsStartAt && votingStartsAt && votingEndsAt)) {
		return null;
	}
	return {
		description: draft.description.trim(),
		submissionsStartAt,
		title: draft.title.trim(),
		type: draft.type,
		votingEndsAt,
		votingStartsAt,
	};
}

const REQUIRED = "This field is required.";

/**
 * What is wrong with each field, or null. A missing date is told by the field
 * itself (it is `required`).
 */
export function contestDraftErrors(
	draft: ContestDraft,
	stored?: StoredDates,
	now: Date = new Date()
): Record<
	"description" | "title" | "votingEndsAt" | "votingStartsAt",
	string | null
> {
	const input = contestInputOf(draft, stored);
	const texts = {
		description: draft.description.trim() ? null : REQUIRED,
		title: draft.title.trim() ? null : REQUIRED,
	};
	if (!input) {
		return { ...texts, votingEndsAt: null, votingStartsAt: null };
	}
	const opens = Date.parse(input.submissionsStartAt);
	const starts = Date.parse(input.votingStartsAt);
	let end: string | null = null;
	if (Date.parse(input.votingEndsAt) <= starts) {
		end = "Voting must end after it starts.";
	} else if (contestPhase(input, now) === "finished") {
		end = "Voting must end in the future.";
	}
	return {
		...texts,
		votingEndsAt: end,
		votingStartsAt:
			starts <= opens ? "Voting must start after pictures open." : null,
	};
}

/** `days` after a `datetime-local` value, same time; "" when there is none yet. */
export const daysAfter = (value: string, days: number): string =>
	shiftInput(value, days * 86_400_000);
