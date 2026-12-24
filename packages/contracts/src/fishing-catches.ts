/**
 * What lives in The Old Pond: 24 things out of TF2's own files, each with a
 * weight range, a price range and how hard it pulls. The rare ones bite at
 * certain hours. Zod free, so client bundles can use it.
 */

export const FISHING_RARITIES = [
	"common",
	"uncommon",
	"rare",
	"legendary",
] as const;
export type FishingRarity = (typeof FISHING_RARITIES)[number];

export interface FishingCatch {
	about: string;
	/** What it sells for in cents, at its lightest and at its heaviest. */
	cents: readonly [number, number];
	/** Weight range in grams. */
	grams: readonly [number, number];
	/** UTC hours it bites, from and up to; missing: all day. May pass midnight. */
	hours?: readonly [number, number];
	id: string;
	name: string;
	/** How often it bites, against everything else that bites at that hour. */
	odds: number;
	/** How hard it fights the line, 1 to 5. */
	pull: number;
	rarity: FishingRarity;
}

const COMMON = { odds: 80, rarity: "common" } as const;
const UNCOMMON = { odds: 35, rarity: "uncommon" } as const;
const RARE = { odds: 14, rarity: "rare" } as const;
const LEGENDARY = { odds: 5, rarity: "legendary" } as const;

export const FISHING_CATCHES = [
	{
		...COMMON,
		about: "Left foot. The right one is still down there.",
		cents: [3, 8],
		grams: [400, 1400],
		id: "boot",
		name: "Lost Boot",
		pull: 1,
	},
	{
		...COMMON,
		about: "Somebody ate the spinach and threw the rest in.",
		cents: [3, 6],
		grams: [50, 450],
		id: "can",
		name: "Spinach Can",
		pull: 1,
	},
	{
		...COMMON,
		about: "No message inside. Just pond.",
		cents: [3, 7],
		grams: [300, 700],
		id: "bottle",
		name: "Empty Bottle",
		pull: 1,
	},
	{
		...COMMON,
		about: "You are late. Dinner was yesterday.",
		cents: [3, 8],
		grams: [80, 600],
		id: "fishbones",
		name: "Fish Bones",
		pull: 1,
	},
	{
		...COMMON,
		about: "Not a fish, and quite upset about it.",
		cents: [4, 9],
		grams: [100, 900],
		id: "frog",
		name: "Pond Frog",
		pull: 2,
	},
	{
		...COMMON,
		about: "Lucky for you, less so for the horse.",
		cents: [4, 8],
		grams: [300, 900],
		id: "horseshoe",
		name: "Rusty Horseshoe",
		pull: 1,
	},
	{
		...COMMON,
		about: "It came up full. Now it is empty.",
		cents: [4, 9],
		grams: [800, 2500],
		id: "bucket",
		name: "Old Bucket",
		pull: 2,
	},
	{
		...COMMON,
		about: "One wheel, two pedals and no rider.",
		cents: [5, 9],
		grams: [2000, 6000],
		id: "wheel",
		name: "Unicycle Wheel",
		pull: 2,
	},
	{
		...UNCOMMON,
		about: "Wrapped in yesterday's paper, and still slippery.",
		cents: [12, 30],
		grams: [800, 5200],
		id: "mackerel",
		name: "Holy Mackerel",
		pull: 3,
	},
	{
		...UNCOMMON,
		about: "It was on a wall once. It got away again.",
		cents: [12, 28],
		grams: [1200, 9800],
		id: "bass",
		name: "Mounted Bass",
		pull: 3,
	},
	{
		...UNCOMMON,
		about: "It floats, so nobody knows how you hooked it.",
		cents: [10, 24],
		grams: [40, 400],
		id: "duck",
		name: "Rubber Duck",
		pull: 2,
	},
	{
		...UNCOMMON,
		about: "Heavy still wants it.",
		cents: [10, 24],
		grams: [250, 1500],
		id: "sandvich",
		name: "Soggy Sandvich",
		pull: 2,
	},
	{
		...UNCOMMON,
		about: "They bit you, not the bait.",
		cents: [10, 22],
		grams: [60, 300],
		id: "teeth",
		name: "Joke Teeth",
		pull: 3,
	},
	{
		...UNCOMMON,
		about: "The truck is probably nearby.",
		cents: [10, 20],
		grams: [150, 500],
		id: "plate",
		name: "Wyoming Plate",
		pull: 2,
	},
	{
		...UNCOMMON,
		about: "Aged in pond water. Demoman says it helps.",
		cents: [12, 26],
		grams: [900, 2600],
		id: "scrumpy",
		name: "Bottle of Scrumpy",
		pull: 2,
	},
	{
		...UNCOMMON,
		about: "It still rings, always at the wrong time.",
		cents: [10, 22],
		grams: [300, 1200],
		id: "clock",
		name: "Alarm Clock",
		pull: 2,
	},
	{
		...RARE,
		about: "Mostly mouth. It comes up when the sun goes down.",
		cents: [40, 95],
		grams: [2000, 12_000],
		hours: [17, 22],
		id: "fishhead",
		name: "Fish Head",
		pull: 4,
	},
	{
		...RARE,
		about: "Whoever dropped it is still drifting.",
		cents: [45, 90],
		grams: [18_000, 60_000],
		hours: [6, 12],
		id: "anchor",
		name: "Small Anchor",
		pull: 4,
	},
	{
		...RARE,
		about: "Walks sideways, smokes, and says it is on your team.",
		cents: [45, 100],
		grams: [1500, 9000],
		hours: [21, 3],
		id: "spycrab",
		name: "Spycrab",
		pull: 4,
	},
	{
		...RARE,
		about: "Keep the lid on. It bites after midnight.",
		cents: [40, 90],
		grams: [5000, 22_000],
		hours: [0, 8],
		id: "bread",
		name: "Bread Specimen",
		pull: 4,
	},
	{
		...RARE,
		about: "The hands stopped when it hit the water.",
		cents: [45, 85],
		grams: [90, 400],
		hours: [12, 18],
		id: "watch",
		name: "Pocket Watch",
		pull: 3,
	},
	{
		...LEGENDARY,
		about: "Somebody dropped the briefcase. Do not tell the Administrator.",
		cents: [150, 280],
		grams: [7000, 18_000],
		hours: [10, 16],
		id: "intel",
		name: "The Intelligence",
		pull: 5,
	},
	{
		...LEGENDARY,
		about: "You did not catch it. It let you.",
		cents: [180, 350],
		grams: [45_000, 210_000],
		hours: [17, 24],
		id: "gator",
		name: "Old Gator",
		pull: 5,
	},
	{
		...LEGENDARY,
		about: "It went down with a boat nobody talks about.",
		cents: [250, 400],
		grams: [11_000, 14_000],
		hours: [2, 10],
		id: "ingot",
		name: "Sunken Australium Bar",
		pull: 5,
	},
] as const satisfies readonly FishingCatch[];

export type FishingCatchId = (typeof FISHING_CATCHES)[number]["id"];

export const FISHING_CATCH_IDS = FISHING_CATCHES.map((c) => c.id) as [
	FishingCatchId,
	...FishingCatchId[],
];

const BY_ID = new Map<string, FishingCatch>(
	FISHING_CATCHES.map((c) => [c.id, c])
);

/** The catch by id. Ids come from the list, so a missing one is a bug. */
export function fishingCatch(id: FishingCatchId): FishingCatch {
	const found = BY_ID.get(id);
	if (!found) {
		throw new Error(`No catch called ${id}`);
	}
	return found;
}

/** Whether it bites in this UTC hour (0 to 23). */
export function bitesAt(thing: FishingCatch, hour: number): boolean {
	if (!thing.hours) {
		return true;
	}
	const [from, to] = thing.hours;
	return from < to ? hour >= from && hour < to : hour >= from || hour < to;
}

/** Everything that bites in this UTC hour. */
export const catchesAt = (
	hour: number
): (FishingCatch & { id: FishingCatchId })[] =>
	FISHING_CATCHES.filter((thing) => bitesAt(thing, hour));
