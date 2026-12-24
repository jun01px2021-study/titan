import {
	THEME_DESIGN_PLACES,
	type ThemeDesign,
	type ThemeDesignPlace,
	type ThemeDesigns,
} from "@hype/contracts/theme-designs";

import { PLACE_WORN } from "./designs-api";

/** What is said once a design is on, and once it is off again. */
export const PUT_ON: Record<ThemeDesignPlace, string> = {
	profile: "Saved. Everyone sees your theme now.",
	site: "Saved. The whole website wears it now.",
};
export const TAKEN_OFF: Record<ThemeDesignPlace, string> = {
	profile: "Your profile is back to its normal look.",
	site: "The website is back to its normal look.",
};

/** The design to open first: the one worn, else the one changed last. */
export function lastUsed({
	designs,
	worn,
	wornSite,
}: ThemeDesigns): ThemeDesign | undefined {
	return (
		designs.find(({ id }) => id === (worn ?? wornSite)) ??
		[...designs].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0]
	);
}

/** The places a design is worn in. */
export const placesOf = (list: ThemeDesigns | undefined, id: string | null) =>
	THEME_DESIGN_PLACES.filter(
		(place) => id !== null && list?.[PLACE_WORN[place]] === id
	);

/** The list after a design was deleted. */
export const withoutDesign = (
	list: ThemeDesigns,
	id: string | null
): ThemeDesigns => ({
	...list,
	designs: list.designs.filter((design) => design.id !== id),
	worn: list.worn === id ? null : list.worn,
	wornSite: list.wornSite === id ? null : list.wornSite,
});
