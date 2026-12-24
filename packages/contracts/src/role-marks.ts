/**
 * Role marks (#766, #767, #1342): the staff, Titan+ and Contributor markers
 * next to a player's name on the website, in the launcher and in game chat.
 * Each one is a small coloured symbol; the name of the role shows only in the
 * tooltip. Game chat draws the same mark as `glyph` in `color`
 * (apps/server services/game/core/chat-icons.ts, titan-chat adminbadge.sp), so
 * a role looks the same everywhere.
 *
 * | mark        | symbol         | colour                                 |
 * |-------------|----------------|----------------------------------------|
 * | Admin       | filled star    | the in-game Admin purple               |
 * | Mod         | filled star    | the in-game Mod green, darkened        |
 * | Titan+      | filled heart   | the Titan+ pink                        |
 * | Contributor | filled diamond | teal, so it reads as no staff star     |
 *
 * Every colour keeps at least 3:1 contrast on both the light and the dark
 * page, so one value serves both themes (WCAG 1.4.11 for graphics).
 *
 * The owner ("root") wears the Admin mark and is called "Admin" everywhere.
 * Only the label is shared: the owner-only rights stay with the root role
 * (packages/auth role-rank, apps/server core/badges).
 */

export type RoleMarkKind = "admin" | "contributor" | "mod" | "plus";

/** The staff / Titan+ badge the server sends (precedence root > admin > mod > plus). */
export type StaffBadge = "root" | "admin" | "mod" | "plus";

export type RoleMarkShape = "diamond" | "heart" | "star";

export interface RoleMarkLook {
	/** CSS colour of the symbol ("#rrggbb"), also its colour in game chat. */
	color: string;
	/** The symbol as one character, as game chat draws it. */
	glyph: string;
	label: string;
	shape: RoleMarkShape;
}

export const ROLE_MARKS: Record<RoleMarkKind, RoleMarkLook> = {
	admin: { color: "#8a45ee", glyph: "★", label: "Admin", shape: "star" },
	contributor: {
		color: "#0d9488",
		glyph: "◆",
		label: "Contributor",
		shape: "diamond",
	},
	mod: { color: "#3a9c30", glyph: "★", label: "Mod", shape: "star" },
	plus: {
		color: "#ef4293",
		glyph: "❤",
		label: "Titan+",
		shape: "heart",
	},
};

/**
 * The Titan+ heart as the website and the launcher write it (#1502): the text
 * heart, with the sign that keeps a phone from drawing its emoji.
 */
export const PLUS_HEART = "\u2665\uFE0E";

/** A mark's colour as game chat writes it: "RRGGBB", no "#". */
export function roleMarkChatColor(kind: RoleMarkKind): string {
	return ROLE_MARKS[kind].color.slice(1).toUpperCase();
}

/** The mark a staff / Titan+ badge shows: the owner wears Admin's. */
export function roleMarkOf(
	badge: StaffBadge
): Exclude<RoleMarkKind, "contributor"> {
	return badge === "root" ? "admin" : badge;
}

/**
 * Every role mark of an account, in the order the profile header has them:
 * the staff star, then the Titan+ heart (the Contributor diamond follows, it
 * needs the repositories). `plus` is Titan+ of its own: staff rights alone
 * give no heart.
 */
export function roleMarksFor(
	role: string | null | undefined,
	plus: boolean
): Exclude<RoleMarkKind, "contributor">[] {
	const staff =
		role === "root" || role === "admin" || role === "mod"
			? roleMarkOf(role)
			: null;
	return [...(staff ? [staff] : []), ...(plus ? (["plus"] as const) : [])];
}

/**
 * The same marks from what the server sends with a player's name: their badge,
 * and `plus` for Titan+ of their own beside a staff badge. Without a badge
 * there are none (chat hides the owner's).
 */
export function roleMarksOf(
	badge: StaffBadge | null | undefined,
	plus = false
): Exclude<RoleMarkKind, "contributor">[] {
	if (!badge) {
		return [];
	}
	return badge === "plus" ? ["plus"] : roleMarksFor(badge, plus);
}

/** The player-facing name of a staff / Titan+ badge ("Admin" for the owner too). */
export function staffBadgeLabel(badge: StaffBadge): string {
	return ROLE_MARKS[roleMarkOf(badge)].label;
}
