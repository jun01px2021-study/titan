/** Pages whose own controls fill the window down to its bottom edge. */
const FULL_WINDOW = [
	"/chat",
	"/arcade/farm",
	"/arcade/fortune",
	"/theme",
] as const;

/**
 * A page that has no room in its bottom right corner: the announcement pill
 * and the plus button would sit on chat's composer, the farm's toolbelt,
 * Fort Fortune's SPIN button or the theme designer's panel.
 */
export const fillsWindow = (pathname: string) =>
	FULL_WINDOW.some((path) => pathname.startsWith(path));
