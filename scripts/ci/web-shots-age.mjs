// Test data of the 18+ answer (#1753) for the Web shots workflow, the sets
// "age-none" and "age-under18" of web-shots-fixtures.mjs: a made-up player who
// has not answered yet, or who said they are under 18. An answer given on the
// page is kept, as on the live site, and a card payment is refused the way
// the live API refuses it without the 18+ answer. The Arcade landing and the
// 404 of a game of chance are made on the server, so they stay signed out.

const CONFIRMED = "2026-01-01T00:00:00.000Z";
const AGE = /^\/api\/core\/age$/;
const CHECKOUT = /^\/api\/commerce\/checkout$/;

const ageOf = (bracket) => ({
	adultConfirmedAt: bracket === "18plus" ? CONFIRMED : null,
	bracket,
	confirmedAt: CONFIRMED,
});

/** The set for a made-up player with this answer. */
export const age = (viewer, bracket) => () => {
	let current = ageOf(bracket);
	return {
		reads: { "/api/core/viewer": () => ({ ...viewer, age: current }) },
		writes: [
			{
				answer: (_match, { answer }) => {
					current = ageOf(answer);
					return { age: current, signedOut: false };
				},
				method: "POST",
				path: AGE,
			},
			{
				answer: () => ({
					error: {
						code: "ADULT_CONFIRMATION_REQUIRED",
						message: "Confirm you are 18 or older to continue",
					},
				}),
				method: "POST",
				path: CHECKOUT,
				status: 403,
			},
		],
	};
};
