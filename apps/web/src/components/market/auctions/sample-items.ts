// Made-up players and items: the auction tests use them, and the Market's
// loading screens draw the items as skeletons (`../samples.ts`).
import type { MarketItem, MarketUser } from "@/components/market/types";

import type { MarketViewer } from "./types";

export const SAMPLE_VIEWER: MarketViewer = {
	credits: 6400,
	userId: "sample-viewer",
};

export const iso = (time: number) => new Date(time).toISOString();

export const item = (
	name: string,
	quality: string,
	image: string,
	price: number,
	type = "Miscellaneous"
): MarketItem => ({
	description: `Sample item. ${name} for tests and loading screens.`,
	id: `sample-${name.toLowerCase().replaceAll(" ", "-")}-${quality.toLowerCase()}`,
	image: `images/items/${image}`,
	legacyId: null,
	name,
	price,
	quality,
	type,
});

const user = (name: string, index: number): MarketUser => ({
	avatar: `/demo/avatars/0${index % 8}.svg`,
	legacyId: null,
	name,
	nameColor: "",
	steamId: `7656119800000${index}`,
	userId: `sample-user-${index}`,
});

export const SAMPLE_SELLER: MarketUser = {
	...user("You", 7),
	userId: SAMPLE_VIEWER.userId,
};
export const SELLERS = [
	"Mika",
	"Dustbowl Dan",
	"rocketjumper",
	"Heavy Lunch",
].map(user);
