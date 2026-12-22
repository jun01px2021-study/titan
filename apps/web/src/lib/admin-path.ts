/** The staff console's home. */
export const ADMIN_HOME = "/admin";

/**
 * The staff console page to go on to after signing in or confirming the
 * second step. Only a page under /admin is kept, so a link from outside
 * cannot send a staff member to another place.
 */
export function adminPathOf(requested: unknown): string {
	const path = typeof requested === "string" ? requested : "";
	return path === ADMIN_HOME ||
		path.startsWith(`${ADMIN_HOME}/`) ||
		path.startsWith(`${ADMIN_HOME}?`)
		? path
		: ADMIN_HOME;
}
