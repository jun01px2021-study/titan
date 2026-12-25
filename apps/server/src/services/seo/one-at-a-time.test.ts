import { describe, expect, test } from "bun:test";

import { oneAtATime } from "./one-at-a-time";

describe("oneAtATime", () => {
	test("starts the next read only when the one before has ended", async () => {
		const run = oneAtATime();
		let running = 0;
		let most = 0;
		const read = (n: number) => async () => {
			running += 1;
			most = Math.max(most, running);
			await Promise.resolve();
			running -= 1;
			return n;
		};
		const values = await Promise.all([1, 2, 3, 4].map((n) => run(read(n))));
		expect(values).toEqual([1, 2, 3, 4]);
		expect(most).toBe(1);
	});

	test("a failed read reaches its own caller and does not stop the next", async () => {
		const run = oneAtATime();
		const failed = run(() => Promise.reject(new Error("no answer")));
		const next = run(() => Promise.resolve("read"));
		await expect(failed).rejects.toThrow("no answer");
		expect(await next).toBe("read");
	});
});
