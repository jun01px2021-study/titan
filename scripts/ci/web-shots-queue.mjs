// Test data of the server queue (#994) for the Web shots workflow, the sets
// "queue-waiting" and "queue-matched" of web-shots-fixtures.mjs. Use them with
// /servers: a made-up signed-in player presses "Join queue", and the page shows
// the search or, with "queue-matched", the kept place a moment later. The
// match has an address nobody runs a server on (RFC 5737).

const QUEUE = /^\/api\/servers\/queue$/;
const CHECK = /^\/api\/servers\/queue\/check$/;
const LEAVE = /^\/api\/servers\/queue\/leave$/;

const SEARCH_MS = 4000;
const KEPT_MS = 90_000;

const IDLE = {
	joinedAt: null,
	match: null,
	needed: 0,
	party: 0,
	state: "idle",
	title: "",
	waitingFor: "players",
};

const queue =
	(viewer, { matched }) =>
	() => {
		let joined = 0;
		let title = "";
		const state = () => {
			if (!joined) {
				return IDLE;
			}
			const waiting = {
				...IDLE,
				joinedAt: new Date(joined).toISOString(),
				needed: 2,
				party: 1,
				state: "waiting",
				title,
			};
			if (!matched || Date.now() - joined < SEARCH_MS) {
				return waiting;
			}
			return {
				...waiting,
				match: {
					connectUrl: "steam://connect/192.0.2.1:27015",
					id: `test-match-${joined}`,
					map: "koth_harvest_final",
					reservedUntil: new Date(joined + SEARCH_MS + KEPT_MS).toISOString(),
					server: "TEST DATA Server",
				},
				needed: 0,
				state: "matched",
			};
		};
		return {
			reads: {
				"/api/core/viewer": () => viewer,
				"/api/servers/queue": state,
			},
			writes: [
				{
					answer: (_match, body) => {
						joined = Date.now();
						title = body?.title ?? "TEST DATA";
						return state();
					},
					method: "POST",
					path: QUEUE,
				},
				{ answer: state, method: "POST", path: CHECK },
				{
					answer: () => {
						joined = 0;
						return { ok: true };
					},
					method: "POST",
					path: LEAVE,
				},
			],
		};
	};

/** Both sets, by name, for one signed-in test player. */
export const queueSets = (viewer) => ({
	"queue-matched": queue(viewer, { matched: true }),
	"queue-waiting": queue(viewer, { matched: false }),
});
