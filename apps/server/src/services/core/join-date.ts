// When a player joined Titan (#1826). The import wrote "not known" as
// 1 January 1970 on the account, and counted as a date it made a player 56
// years old. Every place that shows or uses a join date reads it through
// here: a date before Titan was founded is no date.
import { TITAN_FOUNDED } from "@hype/contracts/flair-titan-birthday";
import { dateOrNull } from "@hype/db/lib/created-at";

/** The first day Titan 2 recorded a join (Titan 1 players were there before). */
export const TITAN2_FIRST_JOIN = new Date("2018-06-13T00:00:00.000Z");

/** The join date a stored value names, or null: empty, zero or before Titan. */
export function joinDateOrNull(value: unknown): Date | null {
	const date = dateOrNull(value);
	return date && date.getTime() >= TITAN_FOUNDED ? date : null;
}

/** The oldest real join date among the values, or null when none is real. */
export function oldestJoinDate(...values: unknown[]): Date | null {
	const times = values.flatMap(
		(value) => joinDateOrNull(value)?.getTime() ?? []
	);
	return times.length > 0 ? new Date(Math.min(...times)) : null;
}
