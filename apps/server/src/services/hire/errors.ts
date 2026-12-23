// Domain errors of player hire (#1758); the global `onError` renders them and
// the game API turns them into `rejected <code>`.
import { DomainError, type ErrorStatus } from "@hype/contracts/errors";

export class HireError extends DomainError {
	constructor(
		status: ErrorStatus,
		code: string,
		message: string,
		details?: Record<string, unknown>,
		options?: { cause?: unknown }
	) {
		super(status, code, message, details, options);
		this.name = "HireError";
	}
}

/** Documented error codes of the routes (describe({ errors })). */
export const HIRE_ERRORS = {
	busy: { code: "HIRE_BUSY", status: 409 },
	insufficientFunds: { code: "INSUFFICIENT_FUNDS", status: 402 },
	invalid: { code: "HIRE_INVALID", status: 400 },
	notAllowed: { code: "HIRE_NOT_ALLOWED", status: 403 },
	notFound: { code: "HIRE_NOT_FOUND", status: 404 },
	notHere: { code: "HIRE_NOT_HERE", status: 409 },
	offerChanged: { code: "HIRE_OFFER_CHANGED", status: 409 },
	wrongState: { code: "HIRE_WRONG_STATE", status: 409 },
} as const;

type HireErrorName = keyof typeof HIRE_ERRORS;

/** `throw hireError("busy", "…")`: the code and status come from the table. */
export function hireError(
	name: HireErrorName,
	message: string,
	options: { cause?: unknown; details?: Record<string, unknown> } = {}
): HireError {
	const { code, status } = HIRE_ERRORS[name];
	return new HireError(
		status,
		code,
		message,
		options.details,
		options.cause === undefined ? undefined : { cause: options.cause }
	);
}

export const jobNotFound = () => hireError("notFound", "This job is gone.");
export const offerNotFound = () =>
	hireError("notFound", "This offer is not open any more.");
