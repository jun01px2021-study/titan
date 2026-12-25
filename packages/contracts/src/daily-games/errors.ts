/**
 * Daily Games: every error code the server answers with, its HTTP status and
 * the sentence shown to the player.
 */
export interface DailyGamesErrorDef {
	message: string;
	status: 403 | 404 | 409;
}

export const DAILY_GAMES_ERRORS = {
	ALREADY_CLAIMED: {
		message: "You already claimed today's coin. The next one comes tomorrow.",
		status: 409,
	},
	BANNED: {
		message: "Your account is banned, so you cannot play Daily Games.",
		status: 403,
	},
	DAILY_GAMES_BUSY: {
		message: "Your game changed. Please try again.",
		status: 409,
	},
	MOVE_NOT_ALLOWED: {
		message: "That choice is not possible right now.",
		status: 409,
	},
	NO_DAILY_COIN: {
		message: "You have no daily coin left. You get a new one every day.",
		status: 409,
	},
	PLAYED_TODAY: {
		message: "You already played this game today. Come back tomorrow.",
		status: 409,
	},
	PLAY_NOT_FOUND: {
		message: "This play does not exist.",
		status: 404,
	},
	PLAY_OPEN: {
		message: "Finish the game you started first.",
		status: 409,
	},
	PLAY_OVER: {
		message: "This play is already over.",
		status: 409,
	},
	POCKET_FULL: {
		message: "Your pocket is full. Play a game first, then claim your coin.",
		status: 409,
	},
	PROFILE_NOT_FOUND: {
		message: "Profile not found",
		status: 404,
	},
} as const satisfies Record<string, DailyGamesErrorDef>;

export type DailyGamesErrorCode = keyof typeof DAILY_GAMES_ERRORS;
