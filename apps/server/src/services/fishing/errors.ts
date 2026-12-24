import { DomainError } from "@hype/contracts/errors";
import { FISHING_RULES } from "@hype/contracts/fishing-rules";

/** Domain error of The Old Pond (the global `onError` renders it). */
export class FishingError extends DomainError {
	declare readonly status: 409;
	constructor(code: string, message: string) {
		super(409, code, message);
		this.name = "FishingError";
	}
}

/** Every code the fishing routes can answer with (OpenAPI + docs). */
export const FISHING_ERRORS = {
	basketFull: () =>
		new FishingError(
			"FISHING_BASKET_FULL",
			`Your basket holds ${FISHING_RULES.basket} catches. Sell some or throw some back first.`
		),
	busy: () =>
		new FishingError("FISHING_BUSY", "Your line moved. Please try again."),
	empty: () =>
		new FishingError(
			"FISHING_NOTHING_THERE",
			"Those catches are not in your basket any more."
		),
	lineOut: () =>
		new FishingError(
			"FISHING_LINE_OUT",
			"You already have a line in the water, maybe on another tab or device."
		),
	noLine: () =>
		new FishingError(
			"FISHING_NO_LINE",
			"That line is not in the water any more. Cast again."
		),
	reelRefused: () =>
		new FishingError(
			"FISHING_REEL_REFUSED",
			"That is not how a line is reeled in. Cast again."
		),
	weekFull: () =>
		new FishingError(
			"ARCADE_WEEK_FULL",
			"You reached this week's credit limit of the arcade games. Your catches stay in the basket until Monday."
		),
} as const;

/** `{ status, code }` pairs for `describe({ errors })`. */
export const fishingErrorDocs = (
	...keys: (keyof typeof FISHING_ERRORS)[]
): { code: string; status: number }[] =>
	keys.map((key) => {
		const { code, status } = FISHING_ERRORS[key]();
		return { code, status };
	});
