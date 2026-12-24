// biome-ignore-all lint/performance/useTopLevelRegex: each pattern is used once, next to the finding it pins
// Several contracts at a time in titan-contracts (#1858). Source pins: there is
// no SourcePawn VM in CI. How many a player may take is decided and tested in
// the API (contract-places.test.ts of challenges-contracts).
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const DIR = join(
	import.meta.dir,
	"../../game/tf/addons/sourcemod/scripting/titan-contracts"
);
const read = (name: string) =>
	readFileSync(join(DIR, `${name}.sp`), "utf8").replaceAll("\r\n", "\n");
const [actions, cache, globals, menu, panel, places, progress, turnIn] = [
	"actions",
	"cache",
	"globals",
	"contracker",
	"panel",
	"places",
	"progress",
	"actions_turnin",
].map(read) as [string, string, string, string, string, string, string, string];

/** A top-level function, from its name to the closing brace in column 0. */
function fn(source: string, name: string): string {
	const m = new RegExp(
		`^[a-zA-Z ]*\\b${name}\\([^;]*?\\)\\n\\{[\\s\\S]*?^\\}`,
		"mu"
	).exec(source);
	if (!m) {
		throw new Error(`function ${name} not found`);
	}
	return m[0];
}

describe("what a player holds", () => {
	test("there is room for the most places the setting allows", () => {
		// contractsSettingsSchema: at most 8 places.
		expect(globals).toContain("#define CONTRACT_HELD_MAX 8");
	});

	test("the list is read, and the single contract of an older API or saved snapshot", () => {
		const listed = fn(cache, "Cache_Listed");
		expect(listed).toContain('"contracts.list"');
		expect(listed).toContain('"contracts.active.runId"');
		expect(fn(cache, "Cache_Path")).toContain('"contracts.list.%d.%s"');
		expect(fn(cache, "Cache_Path")).toContain('"contracts.active.%s"');
	});

	test("an API that sends no number of places gives one", () => {
		expect(fn(places, "Places_Count")).toContain("places > 0 ? places : 1");
	});

	test("a finished contract takes no place", () => {
		expect(fn(places, "Places_Takes")).toContain(
			"status == CONTRACT_STATUS_ACTIVE"
		);
	});

	test("taking or dropping one keeps the streaks of the others", () => {
		const load = fn(cache, "Cache_Load");
		expect(load.indexOf("Cache_Keep(client);")).toBeGreaterThan(-1);
		expect(load.indexOf("Cache_Keep(client);")).toBeLessThan(
			load.indexOf("Cache_Clear(client);")
		);
		expect(fn(cache, "Cache_LoadTask")).toMatch(
			/Objective_ReadState\(filter, task\.st\);\s*Cache_Resume\(task\);/u
		);
	});
});

describe("one event for several contracts", () => {
	const law = fn(progress, "Progress_OnLaw");

	test("counts for each of them once, in one hint", () => {
		expect(law.match(/Progress_Count\(/gu)?.length).toBe(1);
		expect(law).toContain("n < g_iHeld[client]");
		expect(law.match(/Titan_HintShow\(/gu)?.length).toBe(1);
	});

	test("the points go out once, also when it finishes two", () => {
		expect(law.match(/TitanAPI_FlushCounters\(/gu)?.length).toBe(1);
	});
});

describe("turn in and drop", () => {
	test("name the contract, never 'the' contract", () => {
		expect(turnIn).toContain(
			"void Actions_TurnIn(int client, const char[] runId)"
		);
		expect(actions).toContain(
			"void Actions_CancelMenu(int client, const char[] runId)"
		);
		expect(menu).toContain(
			"void ConTracker_Active(int client, const char[] runId)"
		);
	});

	test("one at a time, and only that contract closes", () => {
		for (const source of [
			fn(turnIn, "Actions_TurnIn"),
			fn(actions, "Actions_Abandon"),
		]) {
			expect(source).toContain("Actions_OtherWaits(client, runId)");
		}
		for (const source of [
			fn(turnIn, "Actions_OnTurnInResult"),
			fn(actions, "Actions_OnAbandonResult"),
		]) {
			expect(source).toContain("Places_Close(client, g_sActionRun[client]);");
			expect(source).not.toContain("Cache_Clear(");
		}
	});

	test("the completion notice touches only its own contract", () => {
		expect(fn(actions, "Actions_OnCompleted")).toMatch(
			/int n = Places_Find\(client, runId\);\s*if \(n != -1\)\s*\{\s*g_Contract\[client\]\[n\]\.status = CONTRACT_STATUS_COMPLETE;/u
		);
	});
});

test("the side panel says which kind of contract each block is", () => {
	expect(fn(panel, "Panel_Offer")).toContain("Progress_Label(client, n, ");
	expect(fn(panel, "Panel_Kind")).toContain("Progress_Label(client, n, ");
});
