// The Showdown (#274) is released with its function in the game contract, and
// its text names the limits the server uses. The game server applies it after
// the consume and can give the unit back, so it is no server-side consumable.
import { describe, expect, test } from "bun:test";

import {
	CONSUMABLE_FUNCTIONS,
	SERVER_SIDE_CONSUMABLES,
	SHOWDOWN_FUNCTION,
	SHOWDOWN_LIMIT_HOURS,
	SHOWDOWN_OPPONENT_LEVEL,
	SHOWDOWN_WIN_XP,
	SHOWDOWN_WINS_MAX,
} from "@hype/game-contract";
import { givesRandomItem } from "../commerce/random-items";
import { deliverableItems, RELEASED_ITEMS } from "./released-items";
import { SHOWDOWN } from "./showdown-item";

describe("the Showdown item", () => {
	test("is released once with the game contract", () => {
		const same = (i: { legacyId: number }) => i.legacyId === SHOWDOWN.legacyId;
		expect(RELEASED_ITEMS.filter(same)).toEqual([SHOWDOWN]);
		expect(deliverableItems().filter(same)).toEqual([SHOWDOWN]);
		expect(givesRandomItem(SHOWDOWN)).toBe(false);
	});

	test("the game applies it, so an undelivered one can be refunded", () => {
		const known: readonly string[] = CONSUMABLE_FUNCTIONS;
		const serverSide: readonly string[] = SERVER_SIDE_CONSUMABLES;
		expect(SHOWDOWN.function).toBe(SHOWDOWN_FUNCTION);
		expect(known).toContain(SHOWDOWN.function);
		expect(serverSide).not.toContain(SHOWDOWN.function);
	});

	test("its text names the reward and the limits", () => {
		expect(SHOWDOWN.description).toContain(
			`${SHOWDOWN_WIN_XP.toLocaleString("en-US")} XP`
		);
		expect(SHOWDOWN.description).toContain(
			`at most ${SHOWDOWN_WINS_MAX} times in ${SHOWDOWN_LIMIT_HOURS} hours`
		);
		expect(SHOWDOWN.description).toContain(`level ${SHOWDOWN_OPPONENT_LEVEL}`);
		expect(SHOWDOWN.description).toContain("refused and not spent");
	});
});
