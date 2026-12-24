// The Wardrobe catalogue without zod, for client bundles
// (`@hype/contracts/wardrobe` re-exports it next to its schemas).
//
// Avatar cosmetics bought with credits, one price per kind. The server is the
// single source: it charges `priceCents(item)` and serves this list from
// `GET /api/wardrobe`. The items themselves: ./wardrobe-items.

import { isPoseKind, POSE_KINDS } from "./poses";
import { siteKindWords } from "./site-look-kinds";
import {
	WARDROBE,
	WARDROBE_KINDS,
	type WardrobeItem,
	type WardrobeKind,
} from "./wardrobe-items";
import { tf2Wardrobe } from "./wardrobe-tf2";

export * from "./wardrobe-items";

/** What an item of each kind costs, in credit cents; every moving pose costs
 * the same (./poses). */
const PRICE_CENTS: Readonly<Record<WardrobeKind, number>> = {
	avatar: 6000,
	stance: 1800,
	taunt: 6000,
	unusual: 36_000,
};

export const KIND_LABEL: Record<WardrobeKind, string> = siteKindWords(
	WARDROBE_KINDS,
	"label"
);

/** Longest item id (request validation). */
export const WARDROBE_ITEM_ID_MAX = 64;

export const priceCents = (item: Pick<WardrobeItem, "kind">): number =>
	PRICE_CENTS[item.kind];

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
export const WARDROBE_ACT_KINDS = POSE_KINDS;

/** The kinds that come off when an item of `kind` goes on. */
export const wardrobeKindsOff = (kind: WardrobeKind): WardrobeKind[] =>
	isPoseKind(kind) ? WARDROBE_ACT_KINDS.filter((other) => other !== kind) : [];

/** The worn items that say how the figure stands or moves. */
export function wornPoses(worn: WardrobeLoadout): WardrobeLoadout {
	const out: WardrobeLoadout = {};
	for (const kind of WARDROBE_ACT_KINDS) {
		if (worn[kind]) {
			out[kind] = worn[kind];
		}
	}
	return out;
}

/** Goes up when the camera of a posed avatar changes (tf-stage film-crop.ts),
 * so avatars drawn before are drawn again. 2: the face stays in the circle. */
const POSE_CAMERA = "2";

/**
 * What the figure does with these on, as one text to compare: "" is his usual
 * pose. A Titan 3D avatar keeps the one it was drawn with (#1969).
 */
export const wornPose = (worn: WardrobeLoadout): string => {
	const acts = WARDROBE_ACT_KINDS.flatMap((kind) => worn[kind] ?? []);
	return acts.length > 0 ? [...acts, POSE_CAMERA].join(" ") : "";
};

/**
 * A stored or sent loadout cleaned to known ids of the right kind; anything
 * else (an id that left the catalogue, a still pose stored as a moving one) is dropped.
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
