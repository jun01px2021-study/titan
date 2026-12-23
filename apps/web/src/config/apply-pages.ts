import type { StaffPosition } from "@hype/contracts/staff-applications";
import type { ViewAs } from "@hype/contracts/staff-eligibility";
import type { Route } from "next";

/** The staff roles, how to join and who is running now. */
export const APPLY_PAGE = {
	description:
		"Apply to be a Titan moderator, admin, Hero or card designer: compare the staff roles, see how applications work and back the TF2 players running for staff right now.",
	path: "/apply",
	title: "Join the staff team",
} as const;

/**
 * The application form of each position (#1637): the one list behind the
 * cards on /apply, the forms' own pages and the redirects of the old
 * `/apply?position=` links (lib/addresses/account.ts).
 */
export const APPLY_PAGES = {
	admin: {
		description:
			"Apply to be a Titan admin: look after the game servers, the shop's orders and the site itself.",
		path: "/apply/admin",
		title: "Admin application",
	},
	"card-designer": {
		description:
			"Apply to be a Titan card designer: draw a card for the Series 7 trading card deck.",
		path: "/apply/card-designer",
		title: "Card designer application",
	},
	hero: {
		description:
			"Apply to be a Titan Hero: help the community grow, and report players, bugs and exploits.",
		path: "/apply/hero",
		title: "Hero application",
	},
	moderator: {
		description:
			"Apply to be a Titan moderator: keep the servers, chat and forums friendly.",
		path: "/apply/moderator",
		title: "Moderator application",
	},
} as const satisfies Record<
	StaffPosition,
	{ description: string; path: string; title: string }
>;

/** A form as staff preview it (#1360): the address keeps whose view it is. */
export const previewHref = (position: StaffPosition, view: ViewAs | null) =>
	`${APPLY_PAGES[position].path}?preview=1${view ? `&view=${view}` : ""}` as Route;
