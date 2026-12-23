// Who is who in a hire deal and what it comes to (#1758). Pure (bun-tested).
import type { HireJobView, HireOfferView } from "@hype/contracts/hire";
import {
	HIRE_LIMITS,
	type HireKind,
	type HireSplit,
	hireSplit,
} from "@hype/contracts/hire-rules";

type Terms = Pick<HireJobView, "feePercent" | "minutes" | "pricePerMinute">;

/** The side a player takes who answers an offer: the other one. */
export const takerSide = (kind: HireKind): HireKind =>
	kind === "target" ? "hirer" : "target";

/** My side of a job. */
export const sideOf = (job: HireJobView, steamId: string): HireKind =>
	job.hirer.steamId === steamId ? "hirer" : "target";

/** The other player of my job. */
export const otherOf = (job: HireJobView, steamId: string) =>
	sideOf(job, steamId) === "hirer" ? job.target : job.hirer;

/** The split when every minute is worked. */
export const fullSplit = (terms: Terms): HireSplit =>
	hireSplit({ ...terms, workedSeconds: terms.minutes * 60 });

/** Full minutes left on the clock, a started one counts. */
export const minutesLeft = (
	job: Pick<HireJobView, "minutes" | "workedSeconds">
): number =>
	Math.max(0, Math.ceil((job.minutes * 60 - job.workedSeconds) / 60));

/** A typed whole number inside the range, or null. */
export function wholeIn(text: string, min: number, max: number): number | null {
	const value = Number(text);
	return text.trim() !== "" &&
		Number.isInteger(value) &&
		value >= min &&
		value <= max
		? value
		: null;
}

const USUAL_MINUTES = 30;

/** The minutes a new deal starts at: half an hour, if the offer allows it. */
export const startMinutes = (
	offer: Pick<HireOfferView, "maxMinutes" | "minMinutes">
): number =>
	Math.min(
		offer.maxMinutes,
		Math.max(offer.minMinutes, USUAL_MINUTES, HIRE_LIMITS.minMinutes)
	);
