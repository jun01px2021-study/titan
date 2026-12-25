// Test data of the marks beside a name (#766) for the Web shots workflow, the
// set "names" of web-shots-fixtures.mjs: the live feed, comments, forum and
// "Around you" board, with every player swapped for a made-up one who has the
// Contributor badge and a guild, and every text for a test line. "refetch"
// first, on /activity, a post, a thread, /forum or /leaderboards.

const CONTRIBUTOR = { repos: [{ commits: 12, repo: "titantf/titan" }] };
const GUILD = {
	color: "#3b82f6",
	emblem: "star",
	name: "Test Guild",
	tag: "TEST",
};
const NAMES = ["Test Player", "Test Player With A Very Long Name", "Tester"];
const TEXT = "TEST DATA: a line of text under a name.";
const HTML = `<p>${TEXT}</p>`;
/** What players wrote themselves. */
const WORDS = {
	excerpt: TEXT,
	html: HTML,
	message: TEXT,
	question: TEXT,
	title: "TEST DATA: a title",
};
/** What a player wears or wrote beside the name. */
const LOOKS = ["flair", "tags", "title", "username"];
const BOARD = "https://titan.tf/api/stats/leaderboards/overall";
/** Posts and rows shown: enough for one window. */
const SHOWN = 5;

/** The live answer with made-up players and test lines. */
function swapper() {
	const known = new Map();
	const nameOf = (steamId) => {
		if (!known.has(steamId)) {
			known.set(steamId, NAMES[known.size % NAMES.length]);
		}
		return known.get(steamId);
	};
	const player = (live) => ({
		...live,
		...Object.fromEntries(
			LOOKS.filter((key) => key in live).map((key) => [key, null])
		),
		avatar: "",
		contributor: CONTRIBUTOR,
		guild: GUILD,
		name: nameOf(live.steamId),
		nameColor: "",
	});
	const swap = (value) => {
		if (Array.isArray(value)) {
			return value.map(swap);
		}
		if (value === null || typeof value !== "object") {
			return value;
		}
		if (typeof value.steamId === "string" && typeof value.name === "string") {
			return player(value);
		}
		return Object.fromEntries(
			Object.entries(value).map(([key, inner]) => [
				key,
				typeof inner === "string" && inner && Object.hasOwn(WORDS, key)
					? WORDS[key]
					: swap(inner),
			])
		);
	};
	return swap;
}

/** A post of the feed as a plain one, without what it told about a player. */
const plainPost = (post) => ({
	...post,
	event: null,
	html: HTML,
	kind: "post",
	linkCard: null,
	message: TEXT,
	poll: null,
	quote: null,
});

/** The set for one signed-in test player. */
export const nameMarks = (viewer) => () => {
	const swap = swapper();
	return {
		reads: {
			"/api/core/viewer": () => viewer,
			"/api/forum/threads": swap,
			"/api/forum/threads/*": swap,
			"/api/social/feed": (live) => ({
				...live,
				items: swap(live.items.slice(0, SHOWN).map(plainPost)),
				nextCursor: null,
				pinned: [],
				threads: [],
			}),
			"/api/social/pages/*": swap,
			"/api/social/posts/*": swap,
			"/api/stats/leaderboards/overall/around": async () => {
				const board = await fetch(BOARD).then((answer) => answer.json());
				return { items: swap(board.items.slice(0, SHOWN)) };
			},
		},
		writes: [],
	};
};
