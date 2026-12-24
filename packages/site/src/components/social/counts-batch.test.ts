import { describe, expect, test } from "bun:test";

import { batchedCounts } from "./counts-batch";
import type { LiveCounts } from "./known-counts";

const counts = (id: string): LiveCounts => ({
	commentCount: 1,
	id,
	likeCount: 2,
});

/** Notes what every request asks for; the server leaves out `hidden`. */
function server(max = 50) {
	const requests: string[][] = [];
	const ask = batchedCounts(
		(ids) => {
			requests.push(ids);
			return Promise.resolve(ids.filter((id) => id !== "hidden").map(counts));
		},
		{ max, waitMs: 5 }
	);
	return { ask, requests };
}

describe("the counts of what is on screen", () => {
	test("posts that come on screen together are one request", async () => {
		const { ask, requests } = server();
		const answers = await Promise.all(["a", "b", "c", "a"].map(ask));
		expect(requests).toEqual([["a", "b", "c"]]);
		expect(answers).toEqual(["a", "b", "c", "a"].map(counts));
	});

	test("a post the viewer may not see has no counts", async () => {
		const { ask } = server();
		expect(await Promise.all(["a", "hidden"].map(ask))).toEqual([
			counts("a"),
			null,
		]);
	});

	test("what comes later is asked for again", async () => {
		const { ask, requests } = server();
		await ask("a");
		await ask("a");
		expect(requests).toEqual([["a"], ["a"]]);
	});

	test("never more ids in a request than the server takes", async () => {
		const { ask, requests } = server(2);
		await Promise.all(["a", "b", "c", "d", "e"].map(ask));
		expect(requests).toEqual([["a", "b"], ["c", "d"], ["e"]]);
	});

	test("a failed request fails alone", async () => {
		let down = true;
		const ask = batchedCounts(
			(ids) =>
				down
					? Promise.reject(new Error("offline"))
					: Promise.resolve(ids.map(counts)),
			{ max: 50, waitMs: 5 }
		);
		const failed = await Promise.allSettled([ask("a"), ask("b")]);
		expect(failed.map(({ status }) => status)).toEqual([
			"rejected",
			"rejected",
		]);
		down = false;
		expect(await ask("a")).toEqual(counts("a"));
	});
});
