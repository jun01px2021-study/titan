import {
	DAILY_GAMES_ERRORS,
	type DailyGamesErrorCode,
} from "@hype/contracts/daily-games/errors";
import { DomainError } from "@hype/contracts/errors";

/**
 * Domain error of the Daily Games services. Codes, statuses and texts come
 * from the one table in @hype/contracts/daily-games/errors. The global
 * `onError` renders it.
 */
export class DailyGamesError extends DomainError {
	declare readonly code: DailyGamesErrorCode;
	declare readonly status: 403 | 404 | 409;

	constructor(code: DailyGamesErrorCode, options: { cause?: unknown } = {}) {
		const def = DAILY_GAMES_ERRORS[code];
		super(def.status, code, def.message, undefined, options);
		this.name = "DailyGamesError";
	}
}

/** `{ status, code }` pairs for `describe({ errors })`. */
export const dailyGamesErrorDocs = (
	...codes: DailyGamesErrorCode[]
): { code: string; status: number }[] =>
	codes.map((code) => ({ code, status: DAILY_GAMES_ERRORS[code].status }));
