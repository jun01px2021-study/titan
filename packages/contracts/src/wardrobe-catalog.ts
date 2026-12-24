// The Wardrobe catalogue without zod, for client bundles
// (`@hype/contracts/wardrobe` re-exports it next to its schemas).
//
// Avatar cosmetics bought with credits, which come from play time. Prices are
// set in hours of play (the agreed ladder) and turned into credits by one
// rate, so changing the rate reprices everything. The server is the single
// source: it charges `priceCents(item)` and serves this list from
// `GET /api/wardrobe`.

import { compactNumber, fullNumber, isCompact } from "./number-format";
import { siteKindWords } from "./site-look-kinds";
import { wardrobeArt } from "./wardrobe-art";
import { tf2Wardrobe } from "./wardrobe-tf2";

/** Base earn rate: 1 gem per 3 active minutes at $0.30 a gem. Credits are cents. */
export const CREDIT_CENTS_PER_HOUR = 600;

export const WARDROBE_KINDS = ["stance", "taunt", "avatar", "unusual"] as const;
export type WardrobeKind = (typeof WARDROBE_KINDS)[number];

/** The price ladder, in hours of play. */
export const HOURS: Record<WardrobeKind, number> = {
	avatar: 25,
	stance: 3,
	taunt: 10,
	unusual: 60,
};

export const KIND_LABEL: Record<WardrobeKind, string> = siteKindWords(
	WARDROBE_KINDS,
	"label"
);

export interface WardrobeItem {
	blurb: string;
	/** The moving picture of the preview, when there is one. */
	clip?: string;
	id: string;
	/** Still for the tile (apps/web/public/wardrobe). */
	image: string;
	kind: WardrobeKind;
	name: string;
}

const stance = (n: number, name: string, blurb: string): WardrobeItem => ({
	blurb,
	id: `stance-${n}`,
	image: wardrobeArt(`pose-${n}.webp`),
	kind: "stance",
	name,
});

export const WARDROBE: readonly WardrobeItem[] = [
	stance(1, "At Ease", "Weight on one leg, hands loose. The calm default."),
	stance(2, "Hunker Down", "Low and coiled, ready to bolt."),
	stance(3, "Strut", "Mid-step, all swagger."),
	stance(4, "Kick Step", "Arms crossed, one knee up."),
	stance(5, "Applause", "For when somebody earned it."),
	stance(6, "Open Arms", "Come at me."),
	stance(7, "Lunge", "Leaning in for the next fight."),
	stance(8, "Wave", "A friendly hello on your profile."),
	{
		blurb: "Your avatar dances the Kazotsky Kick on a loop.",
		clip: wardrobeArt("taunt-kazotsky-loop.webp"),
		id: "taunt-kazotsky",
		image: wardrobeArt("taunt-kazotsky.webp"),
		kind: "taunt",
		name: "Kazotsky Kick",
	},
	{
		blurb: "Your avatar laughs every time someone opens your profile.",
		clip: wardrobeArt("avatar-laugh-loop.webp"),
		id: "avatar-laugh",
		image: wardrobeArt("avatar-laugh.webp"),
		kind: "avatar",
		name: "Last Laugh",
	},
	{
		blurb: "Flames lick up from your hat, everywhere your avatar shows.",
		clip: wardrobeArt("unusual-burning-flames-loop.webp"),
		id: "unusual-burning-flames",
		image: wardrobeArt("unusual-burning-flames.webp"),
		kind: "unusual",
		name: "Burning Flames",
	},
	{
		blurb: "A heart circles your head.",
		id: "unusual-circling-heart",
		image: wardrobeArt("unusual-circling-heart.webp"),
		kind: "unusual",
		name: "Circling Heart",
	},
	{
		blurb: "A small storm follows you around.",
		id: "unusual-blizzardy-storm",
		image: wardrobeArt("unusual-blizzardy-storm.webp"),
		kind: "unusual",
		name: "Blizzardy Storm",
	},
];

/** Longest item id (request validation). */
export const WARDROBE_ITEM_ID_MAX = 64;

export const priceCents = (item: Pick<WardrobeItem, "kind">): number =>
	HOURS[item.kind] * CREDIT_CENTS_PER_HOUR;

/** The catalogue entry for `id`, if any. */
export const findWardrobeItem = (id: string): WardrobeItem | undefined =>
	WARDROBE.find((item) => item.id === id);

/** The kind of any Wardrobe item, listed here or TF2's own (./wardrobe-tf2). */
export const wardrobeKindOf = (id: string): WardrobeKind | undefined =>
	findWardrobeItem(id)?.kind ?? tf2Wardrobe(id)?.kind;

/** What a player wears: one item id per kind, or none. */
export type WardrobeLoadout = Partial<Record<WardrobeKind, string>>;

/**
 * The kinds that say how the figure stands or moves. It does one thing at a
 * time, so wearing one of them takes the other two off.
 */
export const WARDROBE_ACT_KINDS = ["stance", "taunt", "avatar"] as const;

const isAct = (kind: WardrobeKind): boolean =>
	(WARDROBE_ACT_KINDS as readonly WardrobeKind[]).includes(kind);

/** The kinds that come off when an item of `kind` goes on. */
export const wardrobeKindsOff = (kind: WardrobeKind): WardrobeKind[] =>
	isAct(kind) ? WARDROBE_ACT_KINDS.filter((other) => other !== kind) : [];

/**
 * A stored or sent loadout cleaned to known ids of the right kind; anything
 * else (an id that left the catalogue, a stance in the taunt slot) is dropped.
 */
export function cleanWardrobe(raw: unknown): WardrobeLoadout {
	const out: WardrobeLoadout = {};
	if (!raw || typeof raw !== "object") {
		return out;
	}
	const record = raw as Record<string, unknown>;
	for (const kind of WARDROBE_KINDS) {
		const id = record[kind];
		if (typeof id === "string" && wardrobeKindOf(id) === kind) {
			out[kind] = id;
		}
	}
	return out;
}

/** "6 h 40 m", "45 m", "3 h", "1,250 h 5 m", "162.7M h" (no minutes from 10K h). */
export function formatPlay(hours: number): string {
	const total = Math.max(0, Math.ceil(hours * 60));
	const h = Math.floor(total / 60);
	const m = total % 60;
	if (h === 0) {
		return `${m} m`;
	}
	if (isCompact(h)) {
		return `${compactNumber(h)} h`;
	}
	return m === 0 ? `${fullNumber(h)} h` : `${fullNumber(h)} h ${m} m`;
}

/** How far the balance is toward an item, and the play left. */
export function progressToward(
	item: Pick<WardrobeItem, "kind">,
	balanceCents: number
) {
	const price = priceCents(item);
	const left = Math.max(0, price - balanceCents);
	return {
		hoursLeft: left / CREDIT_CENTS_PER_HOUR,
		percent: Math.min(100, (balanceCents / price) * 100),
		ready: left === 0,
	};
}
