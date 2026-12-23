// The game contract keeps its own copy of the hire limits and words (that
// package depends on zod only). Both must stay the same.
import { expect, test } from "bun:test";
import {
	HIRE_ENDS,
	HIRE_KINDS,
	HIRE_LIMITS,
	HIRE_STATUSES,
	HIRE_WAITS,
} from "@hype/contracts/hire-rules";
import {
	HIRE_CLOCK_STATES,
	HIRE_GAME_ENDS,
	HIRE_GAME_KINDS,
	HIRE_GAME_LIMITS,
	HIRE_GAME_STATUSES,
	HIRE_GAME_WAITS,
} from "@hype/game-contract";

test("the plugin and the website agree on limits and words", () => {
	expect(HIRE_LIMITS).toMatchObject(HIRE_GAME_LIMITS);
	expect(HIRE_GAME_KINDS).toEqual(HIRE_KINDS);
	expect(HIRE_GAME_STATUSES).toEqual(HIRE_STATUSES);
	expect(HIRE_GAME_WAITS).toEqual(HIRE_WAITS);
	expect(HIRE_GAME_ENDS).toEqual(HIRE_ENDS);
	// Every reason the game reports is one the site knows; "start" is the site's.
	expect(HIRE_CLOCK_STATES.filter((s) => s !== "run").sort()).toEqual(
		HIRE_WAITS.filter((w) => w !== "start").sort()
	);
});
