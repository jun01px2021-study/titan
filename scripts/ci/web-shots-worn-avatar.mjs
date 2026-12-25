// Test data of a player's own avatar (#1604) for the Web shots workflow, the
// set "worn-avatar" of web-shots-fixtures.mjs: a made-up player wears a hat, a
// frame and a backdrop, is on a play streak and wrote the first post of the
// feed. "refetch" first, on /activity: the account button, its dropdown, the
// phone sheet, the side rail and the post show the same picture. The set
// "worn-unusuals" (#1897) gives that player an Unusual effect too, and the feed
// a test post for each of EFFECTS, its author wearing it. On the profile of a
// player who wears one it is the first of them.

/** The last id the API takes; no titan.tf player has it. */
const STEAM_ID = "76561199999999999";
const WORN = {
	backdrop: "backdrop-spectrum",
	frame: "frame-laurel",
	hat: "hat-party",
};
const LEVEL = 42;
const STREAK_DAYS = 12;

/** The effects we drew ourselves, then some of TF2's: the strong glows of
 * 65, 66 and 188, a fire and a storm. */
export const EFFECTS = [
	"sticky-halo",
	"arrow-practice",
	"bread-teleport",
	"circling-doves",
	"circling-sandvich",
	"contested-points",
	"falling-paperwork",
	"foul-balls",
	"ghost-conga",
	"hats-on-hats",
	"open-jar",
	"payload-lap",
	"pocket-sentry",
	"pumpkin-committee",
	"rocket-crossfire",
	"tiny-abduction",
	"unboxing-loop",
	"65",
	"66",
	"188",
	"33",
	"30",
].map((name) => `unusual-${name}`);

const authorOf = ({ user }, flair = WORN) => ({
	avatar: "",
	badge: null,
	birthday: false,
	flair,
	id: user.id,
	legacyId: null,
	level: LEVEL,
	name: user.name,
	nameColor: "",
	plus: false,
	role: "user",
	steamId: STEAM_ID,
	username: null,
});

export const testPost = (item, viewer, text, flair) => ({
	...item,
	author: authorOf(viewer, flair),
	// The live item can be a card, such as a drop: this one is a plain post.
	event: null,
	html: `<p>${text}</p>`,
	kind: "user",
	message: text,
});

/** The set for one signed-in test player. */
export const wornAvatar = (viewer) => () => ({
	reads: {
		"/api/core/viewer": () => ({
			...viewer,
			flair: WORN,
			level: LEVEL,
			levelProgress: 0.5,
			profile: {
				activityStreak: 0,
				avatar: "",
				createdAt: null,
				daily: {},
				id: "test-profile",
				legacyId: null,
				name: viewer.user.name,
				nameColor: "",
				plusUntil: null,
				score: 0,
				steamId: STEAM_ID,
				username: null,
			},
			user: { ...viewer.user, steamId: STEAM_ID },
		}),
		"/api/social/feed": (live) => ({
			...live,
			items: live.items.map((item, index) =>
				index === 0 ? testPost(item, viewer, "Test post") : item
			),
		}),
		"/api/social/levels": (live) => ({
			levels: { ...live.levels, [STEAM_ID]: { flair: WORN, level: LEVEL } },
		}),
		"/api/social/streaks": (live) => ({
			streaks: { ...live.streaks, [STEAM_ID]: STREAK_DAYS },
		}),
	},
	writes: [],
});

/** An effect in the data a page is made from, its still in the HTML, and the
 * number a profile gives its moving version (unusual-motion.tsx). */
const IN_DATA = /(\\"unusual\\":\\")unusual-[a-z0-9-]+/g;
const IN_HTML = /\/art\/unusual\/\d+\.webp/g;
const IN_MOTION = /(\\"\$L[0-9a-f]+\\",null,\{\\"effect\\":)\d+(?=\})/g;

/** The same player with an Unusual, and a post for each of the effects. */
export const wornUnusuals = (viewer) => () => {
	const { reads, writes } = wornAvatar(viewer)();
	const [first] = EFFECTS;
	const drawn = first.slice("unusual-".length);
	return {
		pages: [
			(html) =>
				html
					.replace(IN_DATA, `$1${first}`)
					.replace(IN_HTML, `/art/unusual/${drawn}.webp`)
					.replace(IN_MOTION, `$1\\"${drawn}\\"`),
		],
		reads: {
			...reads,
			"/api/core/viewer": () => ({
				...reads["/api/core/viewer"](),
				flair: { ...WORN, unusual: first },
			}),
			"/api/social/feed": (live) => ({
				...live,
				items: EFFECTS.map((unusual, index) => {
					const post = testPost(live.items[0], viewer, unusual, { unusual });
					// An id for each: the levels answer gives STEAM_ID its own look.
					const steamId = `${STEAM_ID.slice(0, -2)}${index + 10}`;
					return {
						...post,
						author: { ...post.author, id: `test-player-${index}`, steamId },
						id: `test-post-${index}`,
					};
				}),
				nextCursor: null,
				pinned: [],
			}),
		},
		writes,
	};
};
