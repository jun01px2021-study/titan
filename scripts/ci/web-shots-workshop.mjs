// Test data of a Workshop review for the Web shots workflow, the set
// "workshop-admin" of web-shots-fixtures.mjs (#1352): a made-up admin on the
// page of a live leave message, shown as a pending one of a made-up player.
// They change where it goes and its price, then accept it; nothing is saved.

/** /workshop/2e843d6c1a122647d22ec579, "refetch" first. */
const SUBMISSION = "/api/workshop/submissions/2e843d6c1a122647d22ec579";
const PLACEMENT = /^\/api\/workshop\/submissions\/[0-9a-f]{24}\/placement$/;
const ACCEPT = /^\/api\/workshop\/submissions\/[0-9a-f]{24}\/accept$/;

const AUTHOR = {
	avatar: null,
	id: "test-author",
	level: 1,
	name: "TEST AUTHOR",
	nameColor: "",
	rebirths: 0,
	steamId: null,
};

export const workshopAdmin = (viewer) => () => {
	const admin = { ...viewer, user: { ...viewer.user, role: "admin" } };
	let accepted = false;
	let labels = new Map();
	let picked = { currency: "credits", destination: "shop", price: 10_000 };
	const placement = () => ({
		...picked,
		canEdit: !accepted,
		itemId: accepted ? "test-item" : null,
		label: labels.get(picked.destination) ?? "Shop",
		live: true,
		placedAt: accepted ? "2026-12-24T12:00:00.000Z" : null,
	});
	return {
		reads: {
			"/api/core/viewer": () => admin,
			"/api/workshop/destinations": (live) => {
				labels = new Map(live.destinations.map((d) => [d.id, d.label]));
				return live;
			},
			[SUBMISSION]: (live) => ({
				...live,
				changelogs: [],
				permissions: {
					canAccept: !accepted,
					canClose: !accepted,
					canEdit: !accepted,
				},
				submission: {
					...live.submission,
					author: AUTHOR,
					deleted: false,
					result: accepted ? "accepted" : "pending",
				},
			}),
			[`${SUBMISSION}/placement`]: placement,
		},
		writes: [
			{
				answer: (_match, body) => {
					picked = body;
					return placement();
				},
				method: "PUT",
				path: PLACEMENT,
			},
			{
				answer: () => {
					accepted = true;
					return { itemId: "test-item", result: "accepted", tickets: 0 };
				},
				method: "POST",
				path: ACCEPT,
			},
		],
	};
};
