import { describe, expect, test } from "bun:test";
import { staleOutputs } from "../game/docs-gen";
import { pinned, staleIn, staleLists, touchesLists } from "./generated";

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

	test("asks for the versions of the lock file", () => {
		const root = JSON.stringify({
			workspaces: { catalog: { "@a/b": "^1.0.0", zod: "^4.5.4" } },
		});
		const lock = `{
  "catalog": { "@a/b": "^1.0.0", "zod": "^4.5.4" },
  "packages": {
    "@a/b": ["@a/b@1.2.3", "", {}, "sha512-x"],
    "zod": ["zod@4.6.7", "", {}, "sha512-x"],
    "x/zod": ["zod@3.0.0", "", {}, "sha512-x"],
  }
}`;
		expect(JSON.parse(pinned(root, lock)).dependencies).toEqual({
			"@a/b": "1.2.3",
			zod: "4.6.7",
		});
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
