// Who counts in a contract, event by event (titantf/titan#1607): the rule the
// game servers get is read here as the plugin reads it (include/titan/law/
// match.inc: `target.kind` and `gamemodes`), and where the API lets it count.
import { describe, expect, test } from "bun:test";
import { botTask } from "@hype/contracts/law-bots";
import { gamemodeRuleMatches } from "@hype/contracts/law-fit";
import type { LawFilter } from "@hype/game-contract";

import {
	countsAt,
	isRobotPlace,
	offeredAt,
	type PlayerPlace,
} from "./players-only";

const kills = (text: string, filter: LawFilter = { v: 1 }) =>
	botTask({ filter, module: "kill", text }).filter;

const GENERAL = kills("Explosive Weapon Eliminations");
const ROBOTS = kills("Eliminate Robots");

/** Does a kill count? `bot` is what the victim is, `mode` the server's mode. */
function kill({ gamemodes, target }: LawFilter, bot: boolean, mode: string) {
	const named = (rules: string[] = []) =>
		rules.some((rule) => gamemodeRuleMatches(rule, mode));
	return (
		(!target?.kind || (target.kind === "robot") === bot) &&
		(!gamemodes?.any?.length || named(gamemodes.any)) &&
		!named(gamemodes?.none)
	);
}

describe("bot, robot and player kills", () => {
	test("a general contract counts real players only, and nothing in MvM", () => {
		expect(kill(GENERAL, false, "Payload")).toBe(true);
		expect(kill(GENERAL, true, "Payload")).toBe(false);
		for (const mode of [
			"MvM",
			"MvM x1000",
			"Machine Attacks",
			"Attack on Teufort",
		]) {
			expect(kill(GENERAL, true, mode)).toBe(false);
			expect(kill(GENERAL, false, mode)).toBe(false);
		}
	});

	test("a robot contract counts robots, in the robot modes only", () => {
		for (const mode of [
			"MvM",
			"MvM x1000",
			"Machine Attacks",
			"Attack on Teufort",
		]) {
			expect(kill(ROBOTS, true, mode)).toBe(true);
		}
		expect(kill(ROBOTS, true, "Payload")).toBe(false);
		expect(kill(ROBOTS, false, "Payload")).toBe(false);
	});
});

const place = (over: Partial<PlayerPlace> = {}): PlayerPlace => ({
	botsAlone: false,
	map: "pl_upward",
	tags: [],
	...over,
});
const MVM = place({ map: "mvm_ghost_town", tags: ["mvm"] });

describe("where a contract counts", () => {
	test("MvM servers and mvm_ maps are robot places", () => {
		expect(isRobotPlace(MVM)).toBe(true);
		expect(isRobotPlace(place({ tags: ["mvm"] }))).toBe(true);
		expect(isRobotPlace(place({ map: "mvm_decoy" }))).toBe(true);
		expect(isRobotPlace(place())).toBe(false);
	});

	test("a contract for real players needs one to play against", () => {
		expect(countsAt(GENERAL, "kill", place())).toBe(true);
		expect(countsAt(GENERAL, "kill", place({ botsAlone: true }))).toBe(false);
		expect(countsAt(GENERAL, "kill", MVM)).toBe(false);
		expect(countsAt(ROBOTS, "kill", MVM)).toBe(true);
	});

	test("on a robot server the contracts that count there are offered", () => {
		const general = { code: "kill", filter: GENERAL };
		const robots = { code: "kill", filter: ROBOTS };
		expect(offeredAt([general, robots], MVM)).toEqual([robots]);
		expect(offeredAt([general, robots], place())).toEqual([general, robots]);
		expect(offeredAt([general, robots], null)).toEqual([general, robots]);
		// None can count there: any of them is better than no contract.
		expect(offeredAt([general], MVM)).toEqual([general]);
	});
});
