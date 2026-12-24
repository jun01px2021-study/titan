// The kinds of everything a player wears on the website (#1781): the one list
// the Shop, the Loadout, the inventory, the item catalog and the Marketplace
// take their names, their order and their filters from.
//
// A new kind is one entry in SITE_ITEM_KINDS (./site-items) and one here, in
// its place in the row; the three pose kinds are listed as one, "Poses"
// (LISTED_LOOK_KINDS, #1968); a new stored type is one entry in SITE_LOOK_TYPES, and
// one in KIND_OF_TYPE when all its items are of one kind. Until then
// site-look-kinds.test.ts and the server's site-items.test.ts fail.
import { isPoseKind, listedKind, POSE_KIND } from "./poses";
import {
	SITE_THEME_TYPE,
	SITE_WARDROBE_IDS,
	type SiteItemKind,
	siteFlairOfImage,
	siteItemOfFunction,
	siteItemOfLegacyId,
	WEBSITE_THEME_TYPE,
} from "./site-items";
import { tf2WardrobeOfImage } from "./wardrobe-tf2";

export interface SiteLookKind {
	id: SiteItemKind;
	/** One of them, in a few words: "Avatar hat". */
	label: string;
	/** All of them, for chips, filters and titles: "Hats". */
	plural: string;
	/** What the ids of its looks start with: "hat-party". */
	prefix: string;
	/** Its place in the Loadout: "Hat". */
	slot: string;
}

/** Every kind, in the order the site lists them. */
export const SITE_LOOK_KINDS: readonly SiteLookKind[] = [
	{
		id: "theme",
		label: "Profile theme",
		plural: "Profile themes",
		prefix: "theme-",
		slot: "Profile theme",
	},
	{
		id: "siteTheme",
		label: "Site theme",
		plural: "Site themes",
		prefix: "site-",
		slot: "Site theme",
	},
	{
		id: "hat",
		label: "Avatar hat",
		plural: "Hats",
		prefix: "hat-",
		slot: "Hat",
	},
	{
		id: "frame",
		label: "Avatar frame",
		plural: "Frames",
		prefix: "frame-",
		slot: "Frame",
	},
	{
		id: "backdrop",
		label: "Avatar backdrop",
		plural: "Backdrops",
		prefix: "backdrop-",
		slot: "Backdrop",
	},
	{
		id: "nameplate",
		label: "Nameplate",
		plural: "Nameplates",
		prefix: "plate-",
		slot: "Nameplate",
	},
	{
		id: "effect",
		label: "Profile effect",
		plural: "Effects",
		prefix: "effect-",
		slot: "Profile effect",
	},
	{
		id: "banner",
		label: "Profile banner",
		plural: "Banners",
		prefix: "banner-",
		slot: "Banner",
	},
	{
		id: "nameStyle",
		label: "Name style",
		plural: "Name styles",
		prefix: "name-",
		slot: "Name style",
	},
	{
		id: "stance",
		label: "Still pose",
		plural: "Still poses",
		prefix: "stance-",
		slot: "Pose",
	},
	{
		id: "taunt",
		label: "Moving pose",
		plural: "Moving poses",
		prefix: "taunt-",
		slot: "Pose",
	},
	{
		id: "avatar",
		label: "Moving pose",
		plural: "Moving poses",
		prefix: "avatar-",
		slot: "Pose",
	},
	{
		id: "unusual",
		label: "Unusual effect",
		plural: "Unusual effects",
		prefix: "unusual-",
		slot: "Unusual effect",
	},
];

/** A kind as lists, filters and slots have it. */
export interface ListedLookKind extends Omit<SiteLookKind, "id" | "prefix"> {
	id: SiteItemKind | typeof POSE_KIND;
}

const POSES: ListedLookKind = {
	id: POSE_KIND,
	label: "Pose",
	plural: "Poses",
	slot: "Pose",
};

/** Every kind as players see it: the three pose kinds are one (./poses). */
export const LISTED_LOOK_KINDS: readonly ListedLookKind[] =
	SITE_LOOK_KINDS.flatMap((kind): ListedLookKind[] => {
		if (kind.id === "stance") {
			return [POSES];
		}
		return isPoseKind(kind.id) ? [] : [kind];
	});

/** The listed entry of a kind, a stored one or "pose". */
export const listedLookKind = (id: string): ListedLookKind | undefined =>
	LISTED_LOOK_KINDS.find((kind) => kind.id === listedKind(id));

/** The entry of a kind; undefined for a word that is no kind. */
export const siteLookKind = (id: string): SiteLookKind | undefined =>
	SITE_LOOK_KINDS.find((kind) => kind.id === id);

/** One word of each of these kinds: `siteKindWords(KINDS, "plural")`. */
export const siteKindWords = <K extends string>(
	kinds: readonly K[],
	word: "label" | "plural" | "slot"
): Record<K, string> =>
	Object.fromEntries(
		kinds.map((id) => [id, siteLookKind(id)?.[word] ?? id])
	) as Record<K, string>;

/** The kind of a look, by its id in its own catalogue ("hat-party"). */
export const siteKindOfId = (
	id: string | null | undefined
): SiteItemKind | null =>
	SITE_LOOK_KINDS.find(({ prefix }) => id?.startsWith(prefix))?.id ?? null;

/** Stored types whose items are all of one kind. */
const KIND_OF_TYPE: Readonly<Record<string, SiteItemKind>> = {
	[SITE_THEME_TYPE]: "theme",
	[WEBSITE_THEME_TYPE]: "siteTheme",
};

// The address may end in the number of the drawing (./wardrobe-art).
const WARDROBE_PICTURE = /\/wardrobe\/([a-z0-9-]+)\.\w+(?:\?v=\d+)?$/;

/** The Wardrobe look a stored picture shows: a stance's is "pose-1". */
function wardrobeOfImage(image: string | null | undefined): string | null {
	const file = WARDROBE_PICTURE.exec(image ?? "")?.[1];
	const id = file?.replace("pose-", "stance-");
	return id && SITE_WARDROBE_IDS.includes(id) ? id : null;
}

/** What any item of the site says about itself; every field may be missing. */
export interface SiteLookFields {
	/** `function` of the items whose function is public, as lists send it. */
	effect?: string | null;
	function?: string | null;
	image?: string | null;
	/** A number or its text; anything else is no number of the site. */
	legacyId?: unknown;
	type?: string | null;
}

/**
 * The kind of a store item or a copy of one, or null for anything that is not
 * worn on the site. Lists send different fields, so any one of them is enough:
 * the type, the number, the function or the picture.
 */
export function siteKindOf(item: SiteLookFields): SiteItemKind | null {
	const { legacyId, type } = item;
	if (type && Object.hasOwn(KIND_OF_TYPE, type)) {
		return KIND_OF_TYPE[type] ?? null;
	}
	const look =
		(legacyId ? siteItemOfLegacyId(Number(legacyId)) : null) ??
		siteItemOfFunction(item.function ?? item.effect);
	return siteKindOfId(
		look?.id ??
			siteFlairOfImage(item.image) ??
			wardrobeOfImage(item.image) ??
			tf2WardrobeOfImage(item.image)
	);
}
