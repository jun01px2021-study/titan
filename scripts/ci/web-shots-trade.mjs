// A trade offer with test data for the Web shots workflow, part of the sets
// "pets" (#1949) and "mini-hats" (#1998). "refetch" first, then on
// - /trading: the offer that came in, "Accept", "Accept trade",
// - /trading/history: the same trade once it is done.
// The accept is answered here and never reaches titan.tf.

import { signedInPage } from "./web-shots-signed-in.mjs";

const ID = "test-trade";
const DAY_MS = 86_400_000;
const LIST = "/api/market/trades";
const ACCEPT = /^\/api\/market\/trades\/test-trade\/accept$/;
const BOXES = { "/trading": "received", "/trading/history": "history" };

const player = (name, userId) => ({
	avatar: "",
	legacyId: null,
	name,
	nameColor: "",
	steamId: "0",
	userId,
});

/** The offers of `box`, where a visitor of `path` is asked to sign in. */
const offersPage = (path, box) => async (html) => {
	const at = `\\"callbackURL\\":\\"${path}\\"`;
	const page = await signedInPage(path, "OffersList")(html);
	return page.replace(at, `\\"box\\":\\"${box}\\",${at}`);
};

const sideOf = (user, entries) => ({
	credits: 0,
	gems: 0,
	items: entries.map(({ inventoryItemId, item }) => ({
		inventoryItemId,
		item,
	})),
	user,
});

/** One offer; `sides` gives the inventory entries `mine` and `theirs`. */
export function tradeOffer(sides) {
	let done = false;
	const offer = async (accepted) => {
		const { mine, theirs } = await sides();
		const now = Date.now();
		return {
			createdAt: new Date(now - DAY_MS / 24).toISOString(),
			endedAt: accepted ? new Date(now).toISOString() : null,
			expiresAt: new Date(now + 7 * DAY_MS).toISOString(),
			id: ID,
			message: "",
			partner: sideOf(player("Test Player", "test-viewer"), mine),
			ref: "TEST",
			role: "partner",
			sender: sideOf(player("TEST DATA", "test-partner"), theirs),
			status: accepted ? "accepted" : "pending",
		};
	};
	return {
		pages: Object.entries(BOXES).map(([path, box]) => offersPage(path, box)),
		reads: {
			[LIST]: async (_live, query) => {
				const past = query.get("box") === "history";
				const items = done && !past ? [] : [await offer(past)];
				return { items, nextCursor: null, total: items.length };
			},
		},
		writes: [
			{
				answer: () => {
					done = true;
					return { id: ID, status: "accepted" };
				},
				method: "POST",
				path: ACCEPT,
			},
		],
	};
}
