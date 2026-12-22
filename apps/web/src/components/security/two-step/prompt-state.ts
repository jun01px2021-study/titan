// What the "Confirm it's you" form says about a refused check, and how long a
// pause lasts. Pure: the form passes in the error and the clock.
import { TWO_STEP_LOCKED } from "@hype/contracts/two-step";

import { ApiError, errorMessage } from "@/lib/api-client";

const MINUTE_MS = 60_000;

export interface CheckFailure {
	/** Codes are paused until then (ms), or null. A passkey still works. */
	lockedUntil: number | null;
	message: string;
}

/** The browser's own passkey errors in plain words, by error name. */
const PASSKEY_ERRORS: Record<string, string> = {
	InvalidStateError: "This device already has a passkey for your account.",
	NotAllowedError: "The passkey window was closed or ran out. Try again.",
	NotSupportedError: "This device cannot make a passkey for this site.",
	SecurityError: "This browser does not allow passkeys on this page.",
};

/** One line for anything that went wrong with a check or a new method. */
export function twoStepErrorMessage(error: unknown): string {
	const own = error instanceof Error ? PASSKEY_ERRORS[error.name] : undefined;
	return own ?? errorMessage(error);
}

function lockedUntilOf(error: unknown): number | null {
	if (!(error instanceof ApiError && error.code === TWO_STEP_LOCKED)) {
		return null;
	}
	const details = error.details as { lockedUntil?: unknown } | null | undefined;
	const until = new Date(String(details?.lockedUntil)).getTime();
	return Number.isNaN(until) ? null : until;
}

export const failureOf = (error: unknown): CheckFailure => ({
	lockedUntil: lockedUntilOf(error),
	message: twoStepErrorMessage(error),
});

/** Too many wrong codes, and the pause is not over yet. */
export const isLocked = (failure: CheckFailure | null, now: number): boolean =>
	(failure?.lockedUntil ?? 0) > now;

/** "14 minutes", "1 minute", or "less than a minute". */
export function lockWait(until: number, now: number): string {
	const minutes = Math.ceil((until - now) / MINUTE_MS);
	if (minutes <= 0) {
		return "less than a minute";
	}
	return minutes === 1 ? "1 minute" : `${minutes} minutes`;
}
