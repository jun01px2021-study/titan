// Test data of an own listing on the Outpost (#1368) for the Web shots
// workflow, the sets "outpost-own" (a Titan+ member) and "outpost-own-paused"
// (their Titan+ ended) of web-shots-fixtures.mjs: one trade post and one TF2
// listing of a made-up player, with the bump button and the auto-bump
// switch. "refetch" first, on /outpost, /outpost/mine, /outpost/new and
// /outpost/post. The post was last bumped three days ago, so a click on
// "Bump to the top" moves it up; the listing was bumped 12 minutes ago. A
// bump or a switch is kept in this browser only.

const MINUTE = 60_000;
const COOLDOWN = 30 * MINUTE;
const POST_ID = "000000000000000000001368";
const LISTING_ID = "000000000000000000011368";
const POST_WRITE = new RegExp(
	`^/api/market/posts/${POST_ID}/(bump|auto-bump)$`
);
const LISTING_WRITE = new RegExp(
	`^/api/tf2/trading/listings/${LISTING_ID}/(bump|auto-bump)$`
);

const agoIso = (minutes) =>
	new Date(Date.now() - minutes * MINUTE).toISOString();
const nextIso = (bumpedAt) =>
	new Date(Date.parse(bumpedAt) + COOLDOWN).toISOString();
/** The board's order: last bump first. */
const byBump = (items) =>
	items.toSorted((a, b) => Date.parse(b.bumpedAt) - Date.parse(a.bumpedAt));

const switchOf = (on, plus) => (on ? { autoBump: plus ? "on" : "paused" } : {});

const postOf = ({ user }, { bumpedAt, on }, plus) => ({
	allowOffers: true,
	...switchOf(on, plus),
	bumpedAt,
	closedAt: null,
	closedReason: null,
	code: "tst1368",
	createdAt: agoIso(5 * 24 * 60),
	expiresAt: new Date(Date.parse(bumpedAt) + 14 * 24 * 60 * MINUTE),
	has: { credits: 250_000, gems: 500, items: [] },
	id: POST_ID,
	isOwner: true,
	nextBumpAt: nextIso(bumpedAt),
	notes: "TEST DATA: a trade post of your own",
	offerCount: 0,
	status: "open",
	user: {
		avatar: "",
		flair: null,
		legacyId: null,
		level: 1,
		name: user.name,
		nameColor: "",
		steamId: "0",
		userId: user.id,
		username: null,
	},
	wants: [{ amount: null, item: null, kind: "offers" }],
});

const listingOf = ({ user }, { bumpedAt, on }, plus) => ({
	...switchOf(on, plus),
	bumpedAt,
	closedAt: null,
	commentCount: 0,
	createdAt: agoIso(2 * 24 * 60),
	haves: [
		{
			assetId: "1368",
			classes: ["scout", "demoman"],
			iconUrl:
				"/assets/tf/icons/backpack/player/items/demo/bit_trippers_demo.webp",
			name: "Buck Turner All-Stars",
			spec: { defindex: 1016, quality: "unique" },
			tradable: true,
		},
	],
	hidden: false,
	hiddenReason: null,
	id: LISTING_ID,
	note: "TEST DATA: a listing of your own",
	owner: { id: user.id, image: null, name: user.name, steamId: "0" },
	status: "bumped",
	tradeOfferUrl: "",
	wants: [
		{
			item: {
				classes: [],
				iconUrl: "/assets/tf/icons/backpack/player/items/crafting/key.webp",
				name: "Mann Co. Supply Crate Key",
				spec: { defindex: 5072 },
			},
			kind: "item",
			quantity: 1,
		},
	],
});

/** The sets for one signed-in test player. */
export const outpostOwn =
	(viewer, { plus = true } = {}) =>
	() => {
		const maxOpen = plus ? 60 : 30;
		const post = { bumpedAt: agoIso(3 * 24 * 60), on: !plus };
		const listing = { bumpedAt: agoIso(12), on: true };
		const ownPost = () => postOf(viewer, post, plus);
		const ownListing = () => listingOf(viewer, listing, plus);
		/** The live board with the own one at its place; later pages as they are. */
		const board = (own) => (live, query) =>
			query.has("cursor")
				? live
				: { ...live, items: byBump([own(), ...live.items]) };
		/** Your own ones: the one, unless the list asks for closed ones. */
		const mine = (own, filter) => (_live, query) => ({
			items: ["closed", "traded"].includes(query.get(filter)) ? [] : [own()],
			nextCursor: null,
		});
		/** One write path for both: a bump now, or the switch. */
		const change =
			(kept, answer) =>
			([, what], body) => {
				if (what === "bump") {
					kept.bumpedAt = agoIso(0);
				} else {
					kept.on = body.on;
				}
				console.log(`${what} kept in this browser`);
				return answer(what);
			};
		const changePost = change(post, ownPost);
		const changeListing = change(listing, (what) =>
			what === "bump"
				? {
						bumpedAt: listing.bumpedAt,
						nextBumpAt: nextIso(listing.bumpedAt),
					}
				: ownListing()
		);
		return {
			reads: {
				"/api/core/viewer": () => ({ ...viewer, plus }),
				"/api/market/posts": board(ownPost),
				"/api/market/posts/mine": mine(ownPost, "status"),
				"/api/market/posts/usage": () => ({
					itemUse: [],
					maxOpenPosts: maxOpen,
					maxPostsPerItem: 2,
					openPosts: 1,
					plus,
				}),
				"/api/tf2/trading/listings": board(ownListing),
				"/api/tf2/trading/listings/mine": mine(ownListing, "state"),
				"/api/tf2/trading/listings/usage": () => ({ maxOpen, open: 1, plus }),
			},
			writes: ["POST", "PUT"].flatMap((method) => [
				{ answer: changePost, method, path: POST_WRITE },
				{ answer: changeListing, method, path: LISTING_WRITE },
			]),
		};
	};
