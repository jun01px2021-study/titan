// Test data of own themes as other players see them (#1835) for the Web shots
// workflow, the set "theme-seen" of web-shots-fixtures.mjs: three made-up
// members, each in one of the three designs of web-shots-theme-designer.mjs,
// and a fourth player who looks at them. "refetch" first, on /feed/recent:
// - desktop: `hover:a[href="/u/76561199999999991"]` opens the player card,
// - phone: `hold:` on the same link opens the drawer.
// ...991 wears "Smissmas", ...992 "Mint" and ...993 "2Fort nights".

import { postOf } from "./web-shots-post-edit.mjs";
import { LOOKS, NAMES } from "./web-shots-theme-designer.mjs";

const WHEN = "2026-12-24T12:00:00.000Z";
const POST_ID = "00000000000000000000183";

/** A member in their own design; no titan.tf player has the id. */
const wearer = (viewer, i) => ({
	...postOf(viewer, "", null).author,
	flair: {
		own: { id: `test-design-${i + 1}`, look: LOOKS[i] },
		theme: "theme-own",
	},
	id: `test-wearer-${i + 1}`,
	level: 42,
	name: `TEST DATA ${NAMES[i]}`,
	plus: true,
	steamId: `7656119999999999${i + 1}`,
});

/** What GET /api/social/profiles/:steamId answers another player. */
const profileOf = (user) => ({
	activity: { comments: 0, posts: 1, score: 0, threads: 0 },
	background: "",
	badgeShowcase: null,
	bio: { html: "", markdown: "" },
	canComment: true,
	canEdit: false,
	casino: {},
	country: "",
	countryCode: null,
	customUrl: null,
	enlisted: { at: null, generation: 2 },
	featuredItems: [],
	isOwner: false,
	isPrivate: false,
	presence: { lastSeenWebAt: WHEN, serverIp: "", state: "online" },
	ranking: { country: null, overall: { rank: 1, total: 3 }, region: null },
	stats: {
		contractsCompleted: 12,
		credits: 5000,
		deaths: 100,
		dodgeball: {
			s1: { rating: 0, topSpeed: 0 },
			s2: { rating: 0, seasonHigh: 0, topSpeed: 0 },
		},
		events: { killingCamp: 0, summerChallenge: 0, tourOfDestruction: 0 },
		gems: 10,
		hoursPlayed: 120,
		kdr: 2,
		kills: 200,
		level: user.level,
		lifetimeLevel: user.level,
		questsCompleted: 0,
		robotAssists: 0,
		robotDeaths: 0,
		robotKills: 0,
		roundsWon: 0,
		xp: 0,
	},
	statusText: "Come say hi on the 2Fort bridge.",
	user,
	viewable: true,
});

/** The set for one signed-in test player who wears no theme. */
export const themeSeen = (viewer) => () => {
	const wearers = LOOKS.map((_look, i) => wearer(viewer, i));
	const reads = {
		"/api/core/viewer": () => viewer,
		"/api/social/feed": (live) => ({
			...live,
			items: wearers.map((author, i) => ({
				...postOf(viewer, `TEST DATA: I wear ${NAMES[i]}`, null),
				author,
				canDelete: false,
				canEdit: false,
				id: `${POST_ID}${i}`,
			})),
			nextCursor: null,
			pinned: [],
			threads: [],
		}),
	};
	for (const user of wearers) {
		reads[`/api/social/profiles/${user.steamId}`] = () => profileOf(user);
		reads[`/api/social/follows/${user.steamId}/counts`] = () => ({
			followers: 7,
			following: 3,
			isFollowing: false,
		});
	}
	return { reads, writes: [] };
};
