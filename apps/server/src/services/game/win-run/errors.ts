import { DomainError } from "@hype/contracts/errors";

/** Domain error of win runs (#213); the global `onError` renders it. */
export class WinRunError extends DomainError {
	declare readonly status: 404 | 409;
	constructor(status: WinRunError["status"], code: string, message: string) {
		super(status, code, message);
		this.name = "WinRunError";
	}
}

export const runNotFound = () =>
	new WinRunError(404, "WIN_RUN_NOT_FOUND", "That run does not exist.");

export const runActive = () =>
	new WinRunError(409, "WIN_RUN_ACTIVE", "You are in a win run already.");

export const weekDone = () =>
	new WinRunError(
		409,
		"WIN_RUN_WEEK_DONE",
		"You had all your win runs of this week. New ones come on Monday."
	);
