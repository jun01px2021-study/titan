import type { FlairKind } from "@hype/contracts/flair-catalog";
import { listedKind, POSE_KINDS } from "@hype/contracts/poses";
import { listedLookKind } from "@hype/contracts/site-look-kinds";
import type {
	WardrobeKind,
	WardrobeLoadout,
} from "@hype/contracts/wardrobe-catalog";

/** The Wardrobe's slots, each with a list of its own; "pose" holds the three
 * stored kinds of what a figure does (#1968). */
export type LookListKind = "pose" | "unusual";

export type LookSlot =
	| { kind: FlairKind; source: "flair" }
	| { kind: LookListKind; source: "wardrobe" };

const flair = (kind: FlairKind): LookSlot => ({ kind, source: "flair" });
const wardrobe = (kind: LookListKind): LookSlot => ({
	kind,
	source: "wardrobe",
});

/** Slot groups, like the loadout's own (Primary, Cosmetics, ...). */
export const LOOK_GROUPS: { slots: LookSlot[]; title: string }[] = [
	{
		slots: [
			flair("hat"),
			flair("frame"),
			flair("backdrop"),
			wardrobe("unusual"),
			wardrobe("pose"),
		],
		title: "Avatar",
	},
	{ slots: [flair("nameStyle"), flair("nameplate")], title: "Site name" },
	{
		slots: [flair("theme"), flair("banner"), flair("effect")],
		title: "Profile page",
	},
	{ slots: [flair("siteTheme")], title: "Website" },
];

/** The item worn in a slot; of the kinds of pose one is on at a time. */
export const wornLook = (
	worn: WardrobeLoadout,
	kind: LookListKind
): string | undefined =>
	kind === "unusual"
		? worn.unusual
		: POSE_KINDS.map((pose) => worn[pose]).find(Boolean);

/** Whether an item of the Wardrobe belongs in a slot. */
export const inLookSlot = (
	kind: WardrobeKind | undefined,
	slot: LookListKind
): boolean => kind !== undefined && listedKind(kind) === slot;

/** What a slot holds, in the site's own words; a medal has no shop kind. */
export const slotLabel = ({ kind }: LookSlot): string =>
	listedLookKind(kind)?.slot ?? "Medal";

/** The avatar picker of a page (./avatar-change.tsx) is open while the address has `?avatar=choose`. */
export const AVATAR_PICKER_PARAM = "avatar";
export const AVATAR_PICKER_VALUE = "choose";
/** The picker from anywhere, e.g. the account menu: the Loadout's (#434). */
export const AVATAR_PICKER_HREF = `/loadout/website?${AVATAR_PICKER_PARAM}=${AVATAR_PICKER_VALUE}`;
