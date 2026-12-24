import { describe, expect, test } from "bun:test";

import { createRetry } from "./retry";

function clocked() {
	const clock = { ms: 1000 };
	return { clock, retry: createRetry(() => clock.ms) };
}

describe("createRetry", () => {
	test("something never asked for is due", () => {
		expect(clocked().retry.due("a")).toBe(true);
	});

	test("the pause doubles with every failure, up to half a minute", () => {
		const { clock, retry } = clocked();
		for (const pause of [2000, 4000, 8000, 16_000, 30_000, 30_000]) {
			retry.failed("a");
			clock.ms += pause - 1;
			expect(retry.due("a")).toBe(false);
			clock.ms += 1;
			expect(retry.due("a")).toBe(true);
		}
	});

	test("one that loaded starts from the short pause again", () => {
		const { clock, retry } = clocked();
		retry.failed("a");
		retry.failed("a");
		retry.clear("a");
		expect(retry.due("a")).toBe(true);
		retry.failed("a");
		clock.ms += 2000;
		expect(retry.due("a")).toBe(true);
	});

	test("one that can't load is never asked for again, the others are", () => {
		const { clock, retry } = clocked();
		retry.failed("a", true);
		clock.ms += 86_400_000;
		expect(retry.due("a")).toBe(false);
		expect(retry.due("b")).toBe(true);
	});
});
