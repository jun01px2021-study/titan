import { describe, expect, test } from "bun:test";
import { staleOutputs } from "../game/docs-gen";
import { staleIn, staleLists, touchesLists } from "./generated";

const MINUTE_MS = 60_000;

describe("the generated game lists before a push", () => {
	test("only a change that can reach a list starts the check", () => {
		const plugin = "game/tf/addons/sourcemod/scripting/titan-pets/cmd.sp";
		expect(touchesLists(["apps/web/src/a.ts", plugin])).toBe(true);
		expect(touchesLists(["docs/game/CONVARS.md"])).toBe(true);
		expect(touchesLists(["apps/web/src/a.ts", "README.md"])).toBe(false);
		expect(touchesLists(["game/custom/mvm/population/a.pop"])).toBe(false);
	});

	test("reads the names of the stale files, and nothing else", () => {
		expect(
			staleIn(
				"docs/game/CONVARS.md is out of date: run bun run docs:gen\nerror: x\n"
			)
		).toEqual(["docs/game/CONVARS.md"]);
		expect(staleIn("error: ENOENT\n")).toEqual([]);
	});

	// Fails when the generator reads a file that the copy does not have.
	test(
		"the copy of a commit gives the same answer as the whole repository",
		async () => {
			expect(await staleLists("HEAD")).toEqual(staleOutputs());
		},
		MINUTE_MS
	);
});
