import { DomainError } from "@hype/contracts/errors";
import { DEFENCE_ERRORS } from "@hype/contracts/farm-defence";

/**
 * Domain error of the Farm defence services (no HTTP dependencies, so the
 * services stay unit-testable); the global `onError` renders it.
 */
export class DefenceError extends DomainError {
	declare readonly status: 403 | 404 | 409 | 410 | 422;
	constructor(
		status: DefenceError["status"],
		code: string,
		message: string,
		details?: unknown
	) {
		super(status, code, message, details);
		this.name = "DefenceError";
	}
}

export const runNotFound = () =>
	new DefenceError(404, DEFENCE_ERRORS.notFound, "No such defence run");

export const runNotYours = () =>
	new DefenceError(
		403,
		DEFENCE_ERRORS.notYours,
		"This defence run is not yours"
	);

export const runFinished = () =>
	new DefenceError(
		409,
		DEFENCE_ERRORS.finished,
		"This defence run is already over"
	);

export const runExpired = () =>
	new DefenceError(
		410,
		DEFENCE_ERRORS.expired,
		"This defence run ran out of time"
	);

export const dayClosed = (day: number) =>
	new DefenceError(
		409,
		DEFENCE_ERRORS.dayClosed,
		`Daily challenge ${day} is not open`
	);

export const raidClosed = () =>
	new DefenceError(
		409,
		DEFENCE_ERRORS.raidClosed,
		"No robots attack your guild's row now"
	);

export const raidElsewhere = () =>
	new DefenceError(
		409,
		DEFENCE_ERRORS.raidElsewhere,
		"You defended another row today"
	);

export const replayRejected = (reason: string) =>
	new DefenceError(
		422,
		DEFENCE_ERRORS.rejected,
		"This run could not have been played",
		{ reason }
	);
