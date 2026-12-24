/// <reference types="bun" />
import { describe, expect, test } from "bun:test";
import { CONTEST_PHASES } from "@hype/contracts/art-contests";

import { nextPhaseCheck, PHASE_LABEL, phaseDate } from "./phase";

const DATES = {
	submissionsStartAt: "2027-01-01T12:00:00.000Z",
	votingEndsAt: "2027-01-29T12:00:00.000Z",
	votingStartsAt: "2027-01-22T12:00:00.000Z",
};
const NOON = Date.parse(DATES.votingStartsAt);

describe("contest phases on the page", () => {
	test("each phase has a label and names the date that comes next", () => {
		const dates = CONTEST_PHASES.map(
			(phase) => phaseDate({ ...DATES, phase }).at
		);
		expect(dates).toEqual([
			DATES.submissionsStartAt,
			DATES.votingStartsAt,
			DATES.votingEndsAt,
			DATES.votingEndsAt,
		]);
		expect(new Set(Object.values(PHASE_LABEL)).size).toBe(
			CONTEST_PHASES.length
		);
	});

	test("an open page asks again right after the next date", () => {
		const contest = { ...DATES, phase: "submissions" as const };
		expect(nextPhaseCheck(contest, NOON - 60_000)).toBe(61_000);
		// Far away: once an hour, for a date staff move.
		expect(nextPhaseCheck(contest, NOON - 86_400_000)).toBe(3_600_000);
		// A browser clock ahead of the server does not ask all the time.
		expect(nextPhaseCheck(contest, NOON + 60_000)).toBe(10_000);
	});

	test("a finished contest is not asked for again", () => {
		expect(nextPhaseCheck({ ...DATES, phase: "finished" }, NOON)).toBe(false);
	});
});
