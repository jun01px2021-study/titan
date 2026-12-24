import { describe, expect, test } from "bun:test";
import { INTERESTED_NEEDED } from "@hype/contracts/interested";

import {
	interestText,
	joinedText,
	NEEDED,
	quietServers,
	withInterest,
} from "./interested";
import type { Server } from "./types";

function server(
	id: string,
	players: number,
	{ live = true, locked = false, map = "koth_harvest_final", slots = 24 } = {}
): Server {
	return {
		address: `${id}.example:27015`,
		alias: "",
		countryId: "sg",
		featured: false,
		host: "Azure",
		id,
		live,
		region: "sea",
		regionName: "Southeast Asia",
		serverId: id,
		state: live
			? {
					bots: 0,
					hostname: id,
					locked,
					map,
					mapName: map,
					players,
					slots,
					status: "online",
				}
			: null,
		tags: [],
	};
}

const idsOf = (list: readonly Server[], playingOn?: string | null) =>
	quietServers(list, playingOn).map((s) => s.serverId);

describe("which servers have the button", () => {
	test("empty and nearly empty ones", () => {
		expect(
			idsOf([server("empty", 0), server("few", 4), server("going", 5)])
		).toEqual(["empty", "few"]);
	});

	test("Mann vs. Machine gets going with three", () => {
		const map = "mvm_bigrock";
		expect(
			idsOf([
				server("two", 2, { map, slots: 6 }),
				server("three", 3, { map, slots: 6 }),
			])
		).toEqual(["two"]);
	});

	test("not one that is off, has a password or is full", () => {
		expect(
			idsOf([
				server("off", 0, { live: false }),
				server("locked", 0, { locked: true }),
				server("full", 2, { slots: 2 }),
			])
		).toEqual([]);
	});

	test("not the one being played on", () => {
		const list = [server("here", 1), server("there", 1)];
		expect(idsOf(list, "HERE.example:27015")).toEqual(["there"]);
		expect(idsOf(list, "elsewhere.example:27015")).toEqual(["here", "there"]);
		expect(idsOf(list, null)).toEqual(["here", "there"]);
	});
});

describe("what it says", () => {
	test("the count takes as many players as titan.tf does", () => {
		expect(NEEDED).toBe(INTERESTED_NEEDED);
	});

	test("how many of the players it takes, then how many there are", () => {
		expect([0, 2, 5, 7].map(interestText)).toEqual([
			"Interested 0/5",
			"Interested 2/5",
			"Interested 5/5",
			"Interested 7",
		]);
	});

	test("what comes next", () => {
		expect(joinedText(2)).toStartWith("You get a notice at 5 players.");
		expect(joinedText(5)).toStartWith("Enough players for a game.");
	});
});

test("an answer replaces its own server's count alone", () => {
	const a = { count: 1, mine: false, serverId: "a" };
	const b = { count: 3, mine: false, serverId: "b" };
	const pressed = { count: 2, mine: true, serverId: "a" };
	expect(withInterest([a, b], pressed)).toEqual([pressed, b]);
	expect(withInterest([b], pressed)).toEqual([b]);
	expect(withInterest(undefined, pressed)).toBeUndefined();
});
