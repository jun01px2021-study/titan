// Domain errors of challenge cards (#111); the global `onError` renders them
// and the game API turns them into `rejected <code>` (the plugin has a line
// for each code: titan-challenges/cards_actions.sp Cards_Refused).
import { CARD_LIMITS as L } from "@hype/contracts/challenge-cards";
import { DomainError, type ErrorStatus } from "@hype/contracts/errors";

export class CardError extends DomainError {
	constructor(status: ErrorStatus, code: string, message: string) {
		super(status, code, message);
		this.name = "CardError";
	}
}

export const CARD_ERRORS = {
	activeLimit: {
		code: "CARD_ACTIVE_LIMIT",
		message: `You can play ${L.active} challenge cards at once.`,
		status: 409,
	},
	completed: {
		code: "CARD_COMPLETED",
		message: "You have completed this challenge card already.",
		status: 409,
	},
	dailyLimit: {
		code: "CARD_DAILY_LIMIT",
		message: `You can make ${L.createdPerDay} challenge cards a day.`,
		status: 409,
	},
	goal: {
		code: "CARD_GOAL",
		message: "This goal is too low or too high for the objective.",
		status: 400,
	},
	limit: {
		code: "CARD_LIMIT",
		message: `You can have ${L.open} open challenge cards. Delete one first.`,
		status: 409,
	},
	nameBlocked: {
		code: "CARD_NAME_BLOCKED",
		message: "The name contains a word that is not allowed.",
		status: 400,
	},
	nameLength: {
		code: "CARD_NAME_LENGTH",
		message: `The name must be ${L.nameMin} to ${L.nameMax} characters.`,
		status: 400,
	},
	notAllowed: {
		code: "CARD_NOT_ALLOWED",
		message: "You cannot make challenge cards while you are muted.",
		status: 403,
	},
	notFound: {
		code: "CARD_NOT_FOUND",
		message: "This challenge card is gone.",
		status: 404,
	},
	notPlayed: {
		code: "CARD_NOT_PLAYED",
		message: "Play the challenge card before you rate it.",
		status: 409,
	},
	objective: {
		code: "CARD_OBJECTIVE",
		message: "This objective is not available.",
		status: 400,
	},
	own: {
		code: "CARD_OWN",
		message: "You cannot rate your own challenge card.",
		status: 403,
	},
} as const;

/** `throw cardError("notFound")`: code, status and text come from the table. */
export function cardError(name: keyof typeof CARD_ERRORS): CardError {
	const { code, message, status } = CARD_ERRORS[name];
	return new CardError(status, code, message);
}
