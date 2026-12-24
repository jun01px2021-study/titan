// What "Write it for me" answers when it does not fill the draft (#1176). The
// page shows these messages as they are.
import { ASSIST_PER_DAY } from "@hype/contracts/workshop-assist";

import { HttpError } from "../../lib/errors";

const ERRORS = {
	ASSIST_DAY_LIMIT: [
		429,
		`"Write it for me" was used ${ASSIST_PER_DAY} times today, the most the site allows. Try again tomorrow, or fill the item in yourself.`,
	],
	ASSIST_OFF: [
		503,
		'"Write it for me" is turned off at the moment. You can still fill the item in yourself.',
	],
	ASSIST_REFUSED: [
		422,
		"That idea, or what came back for it, has words that are not allowed here. Try another idea.",
	],
	ASSIST_TIMEOUT: [
		503,
		"The answer took too long. Your draft is unchanged. Try again.",
	],
	ASSIST_UNAVAILABLE: [
		503,
		"The writing service did not answer. Your draft is unchanged. Try again later.",
	],
	ASSIST_UNUSABLE: [
		422,
		"What came back does not fit this item. Your draft is unchanged. Try again, or say it another way.",
	],
} as const;
export type AssistErrorCode = keyof typeof ERRORS;

/** For `describe({ errors })`. */
export const ASSIST_ERRORS = Object.entries(ERRORS).map(([code, [status]]) => ({
	code,
	status,
}));

export class AssistError extends HttpError {
	/** Sent as `Retry-After`. */
	readonly retryAfterSeconds: number | undefined;
	constructor(
		code: AssistErrorCode,
		{
			cause,
			retryAfterSeconds,
		}: { cause?: unknown; retryAfterSeconds?: number } = {}
	) {
		const [status, message] = ERRORS[code];
		super(status, code, message);
		this.cause = cause;
		this.retryAfterSeconds = retryAfterSeconds;
	}
}
