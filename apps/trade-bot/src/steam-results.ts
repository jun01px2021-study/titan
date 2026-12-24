// The Steam results the bot reacts to (steam-user EResult).
export const EResult = {
	AccessDenied: 15,
	AccountLoginDeniedThrottle: 87,
	DuplicateRequest: 29,
	Expired: 27,
	InvalidPassword: 5,
	InvalidSignature: 98,
	LoggedInElsewhere: 6,
	RateLimitExceeded: 84,
} as const;

/** The refresh token does not work any more. */
export const TOKEN_REJECTED = new Set<number>([
	EResult.AccessDenied,
	EResult.Expired,
	EResult.InvalidPassword,
	EResult.InvalidSignature,
]);

/** Too many logins: wait. */
export const THROTTLED = new Set<number>([
	EResult.RateLimitExceeded,
	EResult.AccountLoginDeniedThrottle,
]);
