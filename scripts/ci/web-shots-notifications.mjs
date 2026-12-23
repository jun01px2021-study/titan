// Test data of the notifications list (#1662) for the Web shots workflow, the
// set "notifications" of web-shots-fixtures.mjs: a made-up player whose
// notifications come from made-up players with every badge there is. Open the
// bell: 'click:[data-rail-bell]' on a desktop, 'click:button[aria-label^=
// "Notifications"]' in the phone bar.

const MINUTE = 60_000;
const MARK_READ = /^\/api\/core\/notifications\/read$/;
/** Ids of no real account (the last ones the levels read takes). */
const steamId = (n) => `765612022552330${String(n).padStart(2, "0")}`;
const player = (n, name) => ({
	avatar: null,
	name: `TEST DATA ${name}`,
	steamId: steamId(n),
});

const ANA = player(1, "Ana");
const BO = player(2, "Bo");
const LONG = player(3, "with a very long player name");
const DEE = player(4, "Dee");
const GUS = player(5, "Gus");

/** The post or comment `n` a notification opens. */
const postPath = (n) => `/activity/${String(n).padStart(24, "0")}`;

const like = (from, n, quote) => [
	from,
	`liked your post: "${quote}"`,
	postPath(n),
	"social.like",
	"New Like",
];

/** From, what they did, link, type, title; newest first. */
const UNREAD = [
	like(ANA, 1, "First try on the new snow map"),
	like(ANA, 2, "Who is up for Mann vs. Machine tonight?"),
	like(ANA, 3, "My new hat"),
	like(ANA, 4, "Patch notes are out"),
	like(ANA, 5, "That last round was close, well played to both teams"),
	[
		BO,
		'replied to you: "The stairs on the left side are faster, try them once the first gate is open and wait there for the rest of the team"',
		`${postPath(1)}#comment-${"1".padStart(24, "0")}`,
		"social.comment",
		"New Reply",
	],
	[
		LONG,
		'liked your comment: "Count me in"',
		`${postPath(2)}#comment-${"2".padStart(24, "0")}`,
		"social.comment_like",
		"New Like",
	],
	like(DEE, 6, "Free keys for everyone who joins"),
	like(GUS, 6, "Free keys for everyone who joins"),
	like(BO, 6, "Free keys for everyone who joins"),
	[
		GUS,
		"has mentioned you in a comment.",
		`${postPath(3)}#comment-${"3".padStart(24, "0")}`,
		"social.mention",
		"New Mention",
	],
];
const READ = [
	[
		DEE,
		'posted a comment on your profile: "Good games yesterday"',
		"/activity",
		"social.comment",
		"New Comment",
	],
	[
		LONG,
		"followed you back. You are now friends.",
		"/activity",
		"social.follow",
		"New Follower",
	],
];

/** A notification that paid something draws it (#1779); newest of all. */
const LOOT_TEXT =
	"Legend IV: TEST DATA Legend fell. You were #1 with 775,292 damage.";
const LOOT_ITEMS = [
	["Legendary Chest", "Legendary", "images/items/miscellaneous/chest.png"],
	["TEST DATA Golden Key", "Epic", "/art/items/golden-key.webp"],
	["Rare Chest", "Rare", "images/items/miscellaneous/chest.png"],
];
const loot = () => ({
	actor: null,
	category: "system",
	createdAt: new Date(Date.now() - MINUTE).toISOString(),
	href: "/return-of-the-legends",
	id: "test-note-loot",
	message: LOOT_TEXT,
	read: false,
	rewards: {
		items: [
			{
				amount: 87_500,
				currency: "credits",
				image: null,
				itemId: null,
				name: "$875.00",
				quality: null,
				type: null,
			},
			...LOOT_ITEMS.map(([name, quality, image]) => ({
				amount: null,
				currency: null,
				image,
				itemId: null,
				name,
				quality,
				type: null,
			})),
		],
		text: LOOT_TEXT,
	},
	title: "Legend loot",
	type: "legends.loot",
	viewed: true,
});

const notesOf = (rows, read, from) =>
	rows.map(([actor, did, href, type, title], index) => ({
		actor,
		category: "activity",
		createdAt: new Date(Date.now() - (from + index * 4) * MINUTE).toISOString(),
		href,
		id: `test-note-${read ? "read" : "unread"}-${index}`,
		message: `${actor.name} ${did}`,
		read,
		title,
		type,
		viewed: true,
	}));

const EVERY_BADGE = {
	badge: "root",
	contributor: { repos: [{ commits: 12, repo: "titantf/titan" }] },
	guild: { color: "#c2410c", emblem: "crown", name: "Test Guild", tag: "TEST" },
	level: 382,
	rebirths: 15,
};

/** The set for one signed-in test player. */
export const notifications = (viewer) => () => {
	const seen = new Set();
	const all = () =>
		[loot(), ...notesOf(UNREAD, false, 2), ...notesOf(READ, true, 90)].map(
			(n) => (seen.has(n.id) ? { ...n, read: true } : n)
		);
	return {
		reads: {
			"/api/core/notifications": (_live, query) => {
				const items = all().filter(
					(n) => query.get("unread") !== "1" || !n.read
				);
				return {
					items: items.slice(0, Number(query.get("limit")) || 20),
					nextCursor: null,
				};
			},
			"/api/core/viewer": () => ({
				...viewer,
				unreadNotifications: all().filter((n) => !n.read).length,
			}),
			"/api/social/levels": (live) => ({
				levels: {
					...live?.levels,
					...Object.fromEntries(
						[ANA, BO, LONG, DEE, GUS].map((p) => [p.steamId, EVERY_BADGE])
					),
				},
			}),
		},
		writes: [
			{
				answer: (_match, body) => {
					for (const id of body?.ids ?? []) {
						seen.add(id);
					}
					return { updated: body?.ids?.length ?? 0 };
				},
				method: "POST",
				path: MARK_READ,
			},
		],
	};
};
