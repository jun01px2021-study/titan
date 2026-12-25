/**
 * The order of a profile's left column (#1613). The Playing card is always
 * first and is not in the list; the player puts every section under it in
 * their own order, and everyone who opens the profile sees that order.
 *
 *   PUT /api/me/profile-sections  { order: [...ids] }  → ProfileSectionsSettings
 *
 * The saved order is read with the profile (`sectionOrder`). A section with
 * nothing to show stays hidden and keeps its place. No order is the default.
 */
export const PROFILE_SECTIONS_PATH = "/api/me/profile-sections";

/** Every section, in the default order. */
export const PROFILE_SECTIONS = [
	"featured-items",
	"couple",
	"worn",
	"trophies",
	"maniac",
	"badge-showcase",
	"badges",
	"medals",
	"status",
	"staff-progress",
	"bans",
] as const;
export type ProfileSection = (typeof PROFILE_SECTIONS)[number];

/** The names of the sections, as their cards have them. */
export const PROFILE_SECTION_TITLES: Readonly<Record<ProfileSection, string>> =
	{
		"badge-showcase": "Badge Showcase",
		badges: "Badges",
		bans: "Ban history",
		couple: "Married",
		"featured-items": "Featured Items",
		maniac: "Maniac titles",
		medals: "Medals",
		"staff-progress": "Join the staff team",
		status: "Status",
		trophies: "Trophy shelf",
		worn: "Worn in game",
	};

export interface ProfileSectionsSettings {
	/** The saved order; empty: the default. */
	order: string[];
}

const isSection = (id: string): id is ProfileSection =>
	(PROFILE_SECTIONS as readonly string[]).includes(id);

/**
 * Every section in the player's order. A section the saved order does not have
 * (one made later) stands after the section it follows by default.
 */
export function orderedSections(
	saved: readonly string[] | null | undefined
): ProfileSection[] {
	const order = [...new Set(saved ?? [])].filter(isSection);
	if (order.length === 0) {
		return [...PROFILE_SECTIONS];
	}
	PROFILE_SECTIONS.forEach((id, i) => {
		if (!order.includes(id)) {
			const before = PROFILE_SECTIONS[i - 1];
			order.splice(before ? order.indexOf(before) + 1 : 0, 0, id);
		}
	});
	return order;
}

/** Whether an order is the default one: nothing is saved for it. */
export const isDefaultSections = (order: readonly string[]): boolean =>
	order.length === PROFILE_SECTIONS.length &&
	PROFILE_SECTIONS.every((id, i) => order[i] === id);
