/// <reference types="bun" />
import { describe, expect, test } from "bun:test";

import { secondsLeft, TRY_MS } from "./try-store";

describe("trying a site theme on", () => {
	test("counts a minute down in whole seconds and stops at 0", () => {
		expect(secondsLeft(TRY_MS, 0)).toBe(60);
		expect(secondsLeft(TRY_MS, 1)).toBe(60);
		expect(secondsLeft(TRY_MS, 1000)).toBe(59);
		expect(secondsLeft(TRY_MS, TRY_MS + 500)).toBe(0);
	});
});
