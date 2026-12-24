// Run: bun test src/services/events/raid-tag.test.ts
// (The `raid` tag itself: services/legends/raid-schedule.test.ts.)
import { expect, test } from "bun:test";

import { raidTagPolicy } from "./raid-tag";

const EFFECTS = ["supply-x3", "all-crits", "armageddon", "boss-fight"];

test("staff set and clear the timed effects", () => {
	expect(raidTagPolicy([...EFFECTS, "mge"], true)).toEqual([...EFFECTS, "mge"]);
	expect(raidTagPolicy(["mge"], true, EFFECTS)).toEqual(["mge"]);
});

test("a player's effects are dropped, in any case", () => {
	expect(raidTagPolicy(["Supply-X5", " ALL-CRITS ", "mge"], false)).toEqual([
		"mge",
	]);
});

test("a player's edit keeps what staff set, as it was", () => {
	expect(
		raidTagPolicy(["supply-x5", "mge"], false, ["supply-x2", "raid", "surf"])
	).toEqual(["mge", "supply-x2", "raid"]);
});
