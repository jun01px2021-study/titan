import type { FlairKind } from "@hype/contracts/flair-catalog";
import { siteLookKind } from "@hype/contracts/site-look-kinds";
import type { WardrobeKind } from "@hype/contracts/wardrobe-catalog";

export type LookSlot =
	| { kind: FlairKind; source: "flair" }
	| { kind: WardrobeKind; source: "wardrobe" };

const flair = (kind: FlairKind): LookSlot => ({ kind, source: "flair" });
const wardrobe = (kind: WardrobeKind): LookSlot => ({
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
			wardrobe("stance"),
			wardrobe("avatar"),
			wardrobe("taunt"),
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

/** What a slot holds, in the site's own words; a medal has no shop kind. */
export const slotLabel = ({ kind }: LookSlot): string =>
	siteLookKind(kind)?.slot ?? "Medal";

/** The avatar picker of a page (./avatar-change.tsx) is open while the address has `?avatar=choose`. */
export const AVATAR_PICKER_PARAM = "avatar";
export const AVATAR_PICKER_VALUE = "choose";
/** The picker from anywhere, e.g. the account menu: the Loadout's (#434). */
export const AVATAR_PICKER_HREF = `/loadout/website?${AVATAR_PICKER_PARAM}=${AVATAR_PICKER_VALUE}`;
