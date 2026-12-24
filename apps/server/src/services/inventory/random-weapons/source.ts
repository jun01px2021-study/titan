// Tells a weapon the site rolled (#1838) from one that dropped in a mission.
// Pure, and apart from the roller: every list of items asks it.

/** Is it a weapon with random stats, found while playing or unboxed? */
export const isRandomWeapon = (weapon: { source: string }): boolean =>
	weapon.source === "find" || weapon.source === "chest";
