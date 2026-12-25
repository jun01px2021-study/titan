// The Crumpkin Patch (#891) is released with its function in the game contract,
// and its text gives the numbers the plugin uses. The game server applies it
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
import { CRUMPKIN_PATCH } from "./crumpkin-item";
import { deliverableItems, RELEASED_ITEMS } from "./released-items";

const plugin = (name: string) =>
	readFileSync(
		join(
			import.meta.dir,
			"../../../../../game/tf/addons/sourcemod/scripting/titan-consumables",
			name
		),
		"utf8"
	);
const LEAST = /^#define CRUMPKIN_MIN (\d+)/mu;
const MOST = /^#define CRUMPKIN_MAX (\d+)/mu;
const PER_MAP = /^#define CRUMPKIN_PER_MAP (\d+)/mu;
const COOLDOWN = /"titan_consumables_crumpkinpatch_cooldown", "(\d+)"/u;
const PLAYERS = /"titan_consumables_crumpkinpatch_players", "(\d+)"/u;

describe("the Crumpkin Patch item", () => {
	test("is released once with the game contract", () => {
		const same = (i: { legacyId: number }) =>
			i.legacyId === CRUMPKIN_PATCH.legacyId;
		expect(RELEASED_ITEMS.filter(same)).toEqual([CRUMPKIN_PATCH]);
		expect(deliverableItems().filter(same)).toEqual([CRUMPKIN_PATCH]);
		expect(givesRandomItem(CRUMPKIN_PATCH)).toBe(false);
	});

	test("the game applies it, so an undelivered one can be refunded", () => {
		const known: readonly string[] = CONSUMABLE_FUNCTIONS;
		const serverSide: readonly string[] = SERVER_SIDE_CONSUMABLES;
		expect(known).toContain(CRUMPKIN_PATCH.function);
		expect(serverSide).not.toContain(CRUMPKIN_PATCH.function);
	});

	test("its text gives the plugin's numbers", () => {
		const effect = plugin("crumpkin.sp");
		const settings = plugin("globals.sp");
		const text = CRUMPKIN_PATCH.description;
		expect(text).toContain(
			`${LEAST.exec(effect)?.[1]} to ${MOST.exec(effect)?.[1]} crumpkins`
		);
		expect(text).toContain(`${PER_MAP.exec(effect)?.[1]} on each map`);
		const wait = Number(COOLDOWN.exec(settings)?.[1]) / 60;
		expect(text).toContain(`every ${wait} minutes`);
		expect(text).toContain(`at least ${PLAYERS.exec(settings)?.[1]} players`);
		expect(text).toContain("refused and not spent");
	});
});
