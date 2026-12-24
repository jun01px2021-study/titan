// The Fireworks Show (#1979) is released with its function in the game contract,
// and its text gives the numbers the plugins use. The game server applies it
// after the consume and can give the unit back, so it is no server-side
// consumable.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import {
	CONSUMABLE_FUNCTIONS,
	SERVER_SIDE_CONSUMABLES,
} from "@hype/game-contract";
import { givesRandomItem } from "../commerce/random-items";
import { FIREWORKS_SHOW } from "./fireworks-item";
import { deliverableItems, RELEASED_ITEMS } from "./released-items";

const INCLUDE = readFileSync(
	join(
		import.meta.dir,
		"../../../../../game/tf/addons/sourcemod/scripting/include/titan/common/fireworks.inc"
	),
	"utf8"
);
const SECONDS = /^#define TITAN_FIREWORKS_SECONDS (\d+)/mu;
const WAIT = /^#define TITAN_FIREWORKS_WAIT (\d+)/mu;

describe("the Fireworks Show item", () => {
	test("is released once with the game contract", () => {
		const same = (i: { legacyId: number }) =>
			i.legacyId === FIREWORKS_SHOW.legacyId;
		expect(RELEASED_ITEMS.filter(same)).toEqual([FIREWORKS_SHOW]);
		expect(deliverableItems().filter(same)).toEqual([FIREWORKS_SHOW]);
		expect(givesRandomItem(FIREWORKS_SHOW)).toBe(false);
	});

	test("is a Corrupted consumable for 99,999 credits", () => {
		expect(FIREWORKS_SHOW.type).toBe("Consumable");
		expect(FIREWORKS_SHOW.quality).toBe("Corrupted");
		expect(FIREWORKS_SHOW.price).toBe(9_999_900);
	});

	test("the game applies it, so an undelivered one can be refunded", () => {
		const known: readonly string[] = CONSUMABLE_FUNCTIONS;
		const serverSide: readonly string[] = SERVER_SIDE_CONSUMABLES;
		expect(known).toContain(FIREWORKS_SHOW.function);
		expect(serverSide).not.toContain(FIREWORKS_SHOW.function);
	});

	test("its text gives the plugin's numbers", () => {
		const minutes = Number(SECONDS.exec(INCLUDE)?.[1]) / 60;
		const wait = Number(WAIT.exec(INCLUDE)?.[1]) / 60;
		expect(FIREWORKS_SHOW.description).toContain(`: ${minutes} minute,`);
		expect(FIREWORKS_SHOW.description).toContain(`a ${wait} minute wait`);
		expect(FIREWORKS_SHOW.description).toContain("Refused and not spent");
	});
});
