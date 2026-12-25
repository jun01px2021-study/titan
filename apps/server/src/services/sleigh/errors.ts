import { DomainError } from "@hype/contracts/errors";
import { SLEIGH_ERRORS } from "@hype/contracts/sleigh";

/**
 * Domain error of the Sleigh Run services (no HTTP dependencies, so the
 * services stay unit-testable); the global `onError` renders it.
 */
export class SleighError extends DomainError {
	declare readonly status: 403 | 404 | 409 | 410 | 422;
	constructor(
		status: SleighError["status"],
		code: string,
		message: string,
		details?: unknown
	) {
		super(status, code, message, details);
		this.name = "SleighError";
	}
}

export const seasonClosed = (opensAt: Date) =>
	new SleighError(
		409,
		SLEIGH_ERRORS.seasonClosed,
		"Smissmas Sleigh Run is open in December only",
		{ opensAt: opensAt.toISOString() }
	);

export const dayClosed = (day: number) =>
	new SleighError(
		409,
		SLEIGH_ERRORS.dayClosed,
		`The route of day ${day} is not open`
	);

export const runNotFound = () =>
	new SleighError(404, SLEIGH_ERRORS.notFound, "No such sleigh run");

export const runNotYours = () =>
	new SleighError(403, SLEIGH_ERRORS.notYours, "This sleigh run is not yours");

export const runFinished = () =>
	new SleighError(
		409,
		SLEIGH_ERRORS.finished,
		"This sleigh run is already over"
	);

export const runExpired = () =>
	new SleighError(
		410,
		SLEIGH_ERRORS.expired,
		"This sleigh run ran out of time"
	);

export const replayRejected = (reason: string) =>
	new SleighError(
		422,
		SLEIGH_ERRORS.rejected,
		"This run could not have been played",
		{ reason }
	);
