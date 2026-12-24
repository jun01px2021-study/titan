import { DomainError } from "@hype/contracts/errors";
import { MINE_RULES } from "@hype/contracts/mine-rules";

/** Domain error of the mine (the global `onError` renders it). */
export class MineError extends DomainError {
	declare readonly status: 409;
	constructor(code: string, message: string) {
		super(409, code, message);
		this.name = "MineError";
	}
}

/** Every code the mine routes can answer with (OpenAPI + docs). */
export const MINE_ERRORS = {
	busy: () =>
		new MineError("MINE_BUSY", "Your mine changed. Please try again."),
	changed: () =>
		new MineError(
			"MINE_CHANGED",
			"Your mine changed on another tab or device. Look again, then try once more."
		),
	dayFull: () =>
		new MineError(
			"MINE_DAY_FULL",
			`The furnace makes ${MINE_RULES.barsPerDay} bars a day. It is ready again at 00:00 UTC.`
		),
	helperFull: () =>
		new MineError("MINE_HELPER_FULL", "This helper is at its top level."),
	lastVein: () =>
		new MineError("MINE_LAST_VEIN", "You already dig the richest vein."),
	notEnoughOre: () =>
		new MineError("NOT_ENOUGH_ORE", "You do not have enough ore for that."),
	notFull: () =>
		new MineError(
			"MINE_NOT_FULL",
			"Bring every helper to its top level before you blast."
		),
	weekFull: () =>
		new MineError(
			"ARCADE_WEEK_FULL",
			"You reached this week's credit limit of the arcade games. Your ore stays here until Monday."
		),
} as const;

/** `{ status, code }` pairs for `describe({ errors })`. */
export const mineErrorDocs = (
	...keys: (keyof typeof MINE_ERRORS)[]
): { code: string; status: number }[] =>
	keys.map((key) => {
		const { code, status } = MINE_ERRORS[key]();
		return { code, status };
	});
