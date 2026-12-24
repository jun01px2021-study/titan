// Test data of the tournament page for the Web shots workflow (#108): the set
// "tournament" of web-shots-fixtures.mjs, a quarter final with the viewer in
// it. The server renders the live page first, so click "refetch". No player
// here is real, and no write reaches titan.tf.

const DAY_MS = 86_400_000;

/** Days per round, and how many went on from the ones that are counted. */
const ROUNDS = [
	{ advanced: 640, days: 3, entered: 1280, keep: 0, name: "Qualifier" },
	{ advanced: 410, days: 2, entered: 640, keep: 0, name: "1st division" },
	{ advanced: 205, days: 2, entered: 410, keep: 500, name: "2nd division" },
	{ days: 3, keep: 100, name: "Quarter finals" },
	{ days: 2, keep: 50, name: "Semi finals" },
	{ days: 2, keep: 1, name: "Final" },
];
/** The round that is on. */
const OPEN = 3;

const stateOf = (i) => {
	if (i < OPEN) {
		return "done";
	}
	return i === OPEN ? "open" : "upcoming";
};

const rounds = () => {
	// The third round ended a day ago, so the fourth is on its second day.
	const before = ROUNDS.slice(0, OPEN).reduce((sum, r) => sum + r.days, 0);
	let at = Date.now() - (before + 1) * DAY_MS;
	return ROUNDS.map(
		({ advanced = null, days, entered = null, keep, name }, i) => {
			const startsAt = new Date(at).toISOString();
			at += days * DAY_MS;
			return {
				advanced,
				endsAt: new Date(at).toISOString(),
				entered,
				goal: 150,
				keep,
				name,
				startsAt,
				state: stateOf(i),
				task: "Get 150 kills",
			};
		}
	);
};

const player = (name) => ({
	avatar: "",
	id: name,
	level: 40,
	name,
	nameColor: "",
	rebirths: 0,
	steamId: null,
});

const reward = (name, quantity) => ({
	description: "",
	image: "",
	itemId: `test-${name}`,
	label: `${quantity} ${name}`,
	legacyItemId: null,
	name,
	quality: "Unique",
	quantity,
	type: "Display",
});

/** The hub with a quarter final the viewer is in. */
export const tournament = (viewer) => () => {
	const plan = rounds();
	const running = {
		currentRound: OPEN,
		description: "One task per round. The last player left wins.",
		endsAt: plan.at(-1).endsAt,
		id: "0".repeat(24),
		leaders: ["Test Player One", "Test Player Two", "Test Player Three"].map(
			(name, i) => ({
				completedAt: null,
				mine: i === 2,
				place: i + 1,
				player: player(name),
				progress: 140 - i * 26,
				round: OPEN,
			})
		),
		me: {
			completedAt: null,
			place: null,
			progress: 88,
			round: OPEN,
			status: "playing",
		},
		name: "Battle of Titan.TF",
		players: 1280,
		rewards: [
			{ fromPlace: 1, items: [reward("Credits", 5000)], toPlace: 1 },
			{ fromPlace: 2, items: [reward("Credits", 1000)], toPlace: 10 },
		],
		rewardsPaid: false,
		rounds: plan,
		startsAt: plan[0].startsAt,
		status: "running",
		winner: null,
	};
	return {
		reads: {
			"/api/core/viewer": () => viewer,
			"/api/tournaments": () => ({
				current: running,
				last: null,
				next: null,
				past: [
					{
						endedAt: new Date(Date.now() - 40 * DAY_MS).toISOString(),
						id: "1".repeat(24),
						name: "Battle of Titan.TF",
						players: 960,
						winner: player("Test Player Four"),
					},
				],
			}),
		},
		writes: [],
	};
};
