/// <reference types="bun" />
import { describe, expect, test } from "bun:test";
import { TWO_STEP_LOCKED, WRONG_CODE } from "@hype/contracts/two-step";

import { ApiError } from "@/lib/api-client";

import {
	failureOf,
	isLocked,
	lockWait,
	twoStepErrorMessage,
} from "./prompt-state";

const NOW = Date.UTC(2026, 11, 22, 12);
const MINUTE = 60_000;

const named = (name: string) => {
	const error = new Error("The operation either timed out or was not allowed.");
	error.name = name;
	return error;
};

describe("failureOf", () => {
	test("a wrong code says what the server says and does not lock", () => {
		const failure = failureOf(new ApiError(400, WRONG_CODE, "Not right."));
		expect(failure).toEqual({ lockedUntil: null, message: "Not right." });
		expect(isLocked(failure, NOW)).toBe(false);
	});

	test("too many wrong codes lock until the time the server names", () => {
		const failure = failureOf(
			new ApiError(429, TWO_STEP_LOCKED, "Too many wrong codes.", {
				lockedUntil: new Date(NOW + 15 * MINUTE).toISOString(),
			})
		);
		expect(isLocked(failure, NOW)).toBe(true);
		expect(isLocked(failure, NOW + 15 * MINUTE)).toBe(false);
	});

	test("without a time only the message is shown", () => {
		const failure = failureOf(new ApiError(429, TWO_STEP_LOCKED, "Paused."));
		expect(failure).toEqual({ lockedUntil: null, message: "Paused." });
	});
});

test("nothing refused yet is not locked", () => {
	expect(isLocked(null, NOW)).toBe(false);
});

describe("twoStepErrorMessage", () => {
	test("a closed passkey window in plain words", () => {
		expect(twoStepErrorMessage(named("NotAllowedError"))).toBe(
			"The passkey window was closed or ran out. Try again."
		);
	});

	test("a passkey this device already has", () => {
		expect(twoStepErrorMessage(named("InvalidStateError"))).toContain(
			"already has a passkey"
		);
	});
});

describe("lockWait", () => {
	test("whole minutes, rounded up", () => {
		expect(lockWait(NOW + 15 * MINUTE, NOW)).toBe("15 minutes");
		expect(lockWait(NOW + 13.2 * MINUTE, NOW)).toBe("14 minutes");
		expect(lockWait(NOW + 0.4 * MINUTE, NOW)).toBe("1 minute");
	});

	test("over", () => {
		expect(lockWait(NOW - MINUTE, NOW)).toBe("less than a minute");
	});
});
