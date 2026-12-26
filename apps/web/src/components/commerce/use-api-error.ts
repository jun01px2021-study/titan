"use client";

import { LostConnectionError } from "@hype/contracts/lost-connection";

import { ApiError } from "@/lib/api-client";
import { countLabel } from "@/lib/format";
import { toastSignedOut } from "@/lib/signed-out";
import { toast } from "@/lib/toast";

/** The wait after "too many requests" when the server names none. */
const LIMIT_WAIT_MS = 15_000;

/** How long the server asks to wait after "too many requests", else null. */
export function limitWait(error: unknown): number | null {
	return error instanceof ApiError && error.status === 429
		? (error.retryAfterMs ?? LIMIT_WAIT_MS)
		: null;
}

/** Toast an API error with the server's message (falls back to a generic one). */
export function toastError(error: unknown, fallback = "Something went wrong") {
	if (error instanceof ApiError) {
		if (error.status === 401) {
			toastSignedOut();
			return;
		}
		toast.error(error.message || fallback);
		return;
	}
	toast.error(error instanceof LostConnectionError ? error.message : fallback);
}

/**
 * Toast a purchase that failed. At a limit it says that nothing was bought,
 * that the amount stays on the page and when to try again (#1823).
 */
export function toastBuyError(error: unknown) {
	const wait = limitWait(error);
	if (wait === null) {
		toastError(error);
		return;
	}
	const seconds = Math.max(1, Math.ceil(wait / 1000));
	toast.error("Too many requests. Nothing was bought just now.", {
		description: `Your amount is kept. Try again in ${countLabel(seconds, "second")}.`,
	});
}
