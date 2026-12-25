// The log line of a Strange count that went up (#1358).
import { describe, expect, test } from "bun:test";

import { noteStrangeKills } from "./strange-proof";

/** A context that keeps what is to run after the commit. */
function fakeCtx() {
	const after: (() => void)[] = [];
	return {
		after,
		ctx: {
			afterCommit: (fn: () => void) => {
				after.push(fn);
			},
			server: { name: "Test server" },
		},
	};
}

describe("the log line of Strange kills", () => {
	test("waits for the commit, one line for the whole batch", () => {
		const { after, ctx } = fakeCtx();
		noteStrangeKills(ctx, "koth_viaduct", [
			{ itemId: "a", kills: 2, total: 7 },
			{ itemId: "b", kills: 1, total: 1 },
		]);
		expect(after).toHaveLength(1);
	});

	test("is not written when no Strange item got a kill", () => {
		const { after, ctx } = fakeCtx();
		noteStrangeKills(ctx, "koth_viaduct", []);
		expect(after).toHaveLength(0);
	});
});
