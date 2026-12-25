import { describe, expect, test } from "bun:test";

import {
	ApiError,
	attemptFinished,
	errorMessage,
	outcomeUncertain,
} from "./http-client";
import {
	asLostConnection,
	LOST_CONNECTION,
	LostConnectionError,
} from "./lost-connection";

describe("a lost connection", () => {
	test("reads the same in every browser", () => {
		for (const words of [
			"Failed to fetch",
			"Failed to fetch (titan.tf)",
			"Load failed",
			"Load failed (titan.tf)",
			"NetworkError when attempting to fetch resource.",
		]) {
			const thrown = new TypeError(words);
			const error = asLostConnection(thrown);
			expect(errorMessage(error)).toBe(LOST_CONNECTION);
			expect(error).toBeInstanceOf(LostConnectionError);
			expect(error).toBeInstanceOf(TypeError);
			expect((error as LostConnectionError).cause).toBe(thrown);
			// The change may have gone through: the same press can be sent again.
			expect(outcomeUncertain(error)).toBe(true);
			expect(attemptFinished(error)).toBe(false);
		}
	});

	test("every other error stays as it is", () => {
		for (const error of [
			new ApiError(409, "CONFLICT", "That slot is taken"),
			new DOMException("aborted", "AbortError"),
			new TypeError("Failed to fetch dynamically imported module: /a.js"),
			new TypeError("undefined is not a function"),
			new Error("Failed to fetch"),
			null,
		]) {
			expect(asLostConnection(error)).toBe(error);
		}
	});
});
