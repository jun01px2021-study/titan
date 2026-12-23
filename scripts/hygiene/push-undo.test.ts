// The pre-push check that refuses to undo recent work (scripts/ci/undo.ts).
// The case is real: 684b3031 was built from the commit before 32aa8ce0, so it
// took that commit's files back; 14126a6a restored them (#1412).
import { describe, expect, test } from "bun:test";

import {
	findUndone,
	parseChanges,
	parseHistory,
	undoMessage,
} from "../ci/undo";

const HISTORY =
	parseHistory(`commit 32aa8ce0bdf3549b163cc9a2c0eb4684340a94f0 Community contract: rewards by place and a home page card

:100644 100644 230d58cdbc4eeb6f5a2299ae6fffd3c29e25cbe1 716828deee9df2ee44967724d47aa35fdbe8bdc2 M\tpackages/contracts/src/challenges.ts
:000000 100644 0000000000000000000000000000000000000000 10c50a0c64f8b041333dceb289ac43e7b20accfd A\tpackages/contracts/src/community-rewards.ts
commit 5a5c226e58f9114db33f69c312fa5e78467d2440 Server build: ship the collectable-usable-fix script in the image

:100644 100644 7e3c11b8eb81e883e82029a4512a3f4b97ddcbb8 738fdd493dcbc3adcd146fec56139a3d0c62304e M\tapps/server/tsdown.config.ts
`);
const PUSH =
	parseChanges(`:000000 100644 0000000000000000000000000000000000000000 61d5238dbef22f98286190b49a1be55225b6905b A\tgame/server/mission_archive.py
:100644 100644 44dec0e47562bb0861a00e7c9aeedbfaea79f63c 7272221bbb418cd730b70bc73cff690f4dae8ca3 M\tgame/server/rotations/mvm.txt
:100644 100644 716828deee9df2ee44967724d47aa35fdbe8bdc2 230d58cdbc4eeb6f5a2299ae6fffd3c29e25cbe1 M\tpackages/contracts/src/challenges.ts
:100644 000000 10c50a0c64f8b041333dceb289ac43e7b20accfd 0000000000000000000000000000000000000000 D\tpackages/contracts/src/community-rewards.ts
`);
const MESSAGE = "MvM: every file the missions name is there now";
const CHALLENGES = "packages/contracts/src/challenges.ts";

describe("a push that undoes recent work", () => {
	test("684b3031 is refused, with the commit and only the files it took back", () => {
		const undone = findUndone(PUSH, HISTORY, MESSAGE);
		expect(undone).toEqual([
			{
				files: [CHALLENGES, "packages/contracts/src/community-rewards.ts"],
				sha: "32aa8ce0bdf3549b163cc9a2c0eb4684340a94f0",
				subject: "Community contract: rewards by place and a home page card",
			},
		]);
		const message = undoMessage(undone);
		expect(message).toContain("32aa8ce0bd Community contract");
		expect(message).toContain("git fetch origin main");
		expect(message).toContain("Reverts: 32aa8ce0bd");
	});

	test("its own files alone are fine", () => {
		const own = PUSH.filter(({ path }) => path.startsWith("game/"));
		expect(findUndone(own, HISTORY, MESSAGE)).toEqual([]);
	});

	test("a new change to a file somebody just changed is fine", () => {
		const next = PUSH.filter(({ path }) => path === CHALLENGES).map(
			(change) => ({ ...change, after: "a".repeat(40) })
		);
		expect(findUndone(next, HISTORY, MESSAGE)).toEqual([]);
	});

	test("on purpose is fine once the message names the commit, not another one", () => {
		for (const line of [
			"Reverts: 32aa8ce0",
			"Reverts: 5a5c226e, 32aa8ce0bdf3549b163cc9a2c0eb4684340a94f0",
			"This reverts commit 32aa8ce0bdf3549b163cc9a2c0eb4684340a94f0.",
		]) {
			expect(findUndone(PUSH, HISTORY, `${MESSAGE}\n\n${line}`)).toEqual([]);
		}
		const other = findUndone(PUSH, HISTORY, `${MESSAGE}\n\nReverts: 5a5c226e`);
		expect(other).toHaveLength(1);
	});

	test("a file that goes back two versions undoes both commits", () => {
		const later = {
			changes: [
				{
					after: "b".repeat(40),
					before: "716828deee9df2ee44967724d47aa35fdbe8bdc2",
					path: CHALLENGES,
				},
			],
			sha: "c".repeat(40),
			subject: "Later change",
		};
		const undone = findUndone(PUSH, [later, ...HISTORY], MESSAGE);
		expect(undone.map(({ subject }) => subject)).toEqual([
			"Later change",
			"Community contract: rewards by place and a home page card",
		]);
	});
});
