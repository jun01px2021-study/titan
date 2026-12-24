// Errors of the sponsored quest services (no HTTP here); the global `onError`
// renders them.
import { DomainError, type ErrorStatus } from "@hype/contracts/errors";

export class SponsoredQuestError extends DomainError {
	constructor(
		status: ErrorStatus,
		code: string,
		message: string,
		details?: Record<string, unknown>,
		options?: { cause?: unknown }
	) {
		super(status, code, message, details, options);
		this.name = "SponsoredQuestError";
	}
}

/** Documented error codes of the routes (describe({ errors })). */
export const SPONSORED_QUEST_ERRORS = {
	dailyLimit: { code: "SPONSORED_QUEST_DAILY_LIMIT", status: 409 },
	insufficientFunds: { code: "INSUFFICIENT_FUNDS", status: 402 },
	invalid: { code: "SPONSORED_QUEST_INVALID", status: 400 },
	notEligible: { code: "SPONSORED_QUEST_NOT_ELIGIBLE", status: 403 },
	notFound: { code: "SPONSORED_QUEST_NOT_FOUND", status: 404 },
	openLimit: { code: "SPONSORED_QUEST_OPEN_LIMIT", status: 409 },
	ownQuest: { code: "SPONSORED_QUEST_OWN", status: 403 },
	wrongState: { code: "SPONSORED_QUEST_WRONG_STATE", status: 409 },
} as const;
const E = SPONSORED_QUEST_ERRORS;

export const questNotFound = () =>
	new SponsoredQuestError(
		E.notFound.status,
		E.notFound.code,
		"This sponsored quest does not exist."
	);

export const questInvalid = (message: string, field: string) =>
	new SponsoredQuestError(E.invalid.status, E.invalid.code, message, { field });

export const questWrongState = (message: string) =>
	new SponsoredQuestError(E.wrongState.status, E.wrongState.code, message);

export const questNotEligible = (reasons: readonly string[]) =>
	new SponsoredQuestError(
		E.notEligible.status,
		E.notEligible.code,
		reasons[0] ?? "You cannot sponsor a quest.",
		{ reasons }
	);
