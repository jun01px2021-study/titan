// Test data of the "!" marks (#1869) for the Web shots workflow, the set
// "marks" of web-shots-fixtures.mjs: a made-up player with something new or
// waiting in Guilds, Arcade, Workshop, Market and the Trade Outpost. The pages
// are the live site's. "refetch" first; opening a section's page clears what
// is new there, as on the server.

const SEEN = /^\/api\/me\/news\/seen$/;
const ids = (section, count) =>
	Array.from({ length: count }, (_, n) => `test-${section}-${n + 1}`);

/** Section, how many are new, what waits. */
const NEWS = [
	["arcade", 0, ["farm-check-in", "farm-water", "fortune-check-in"]],
	["dailies", 0, ["daily-reward"]],
	["guild-contracts", 3],
	["guild-posts", 2],
	["lottery", 1],
	["offers", 0, ["trade-offer"]],
	["outpost", 1, ["post-ending"]],
	["sold", 2],
	["votes", 1],
	["weapon-votes", 2],
	["workshop", 1],
];

const sectionOf = ([id, count, todo = []]) => ({
	at: new Date().toISOString(),
	claim: todo.length > 0,
	count,
	id,
	ids: ids(id, count),
	...(todo.length > 0
		? { todo: todo.map((kind) => ({ id: `test-${kind}`, kind })) }
		: {}),
});

/** The set for one signed-in test player. */
export const marks = (viewer) => () => {
	const seen = new Set();
	const news = () => ({
		off: [],
		sections: NEWS.map(sectionOf)
			.map((one) => (seen.has(one.id) ? { ...one, count: 0, ids: [] } : one))
			.filter(({ claim, count }) => claim || count > 0),
	});
	return {
		reads: {
			"/api/core/viewer": () => viewer,
			"/api/me/news": news,
		},
		writes: [
			{
				answer: (_match, body) => {
					seen.add(body?.section);
					return news();
				},
				method: "PUT",
				path: SEEN,
			},
		],
	};
};
