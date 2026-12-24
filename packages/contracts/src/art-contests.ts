/**
 * Art contests (`/api/contests`, #404): staff set one up with a type and its
 * dates, players send in one picture each, everyone votes, and staff confirm
 * the winner, whose art is then used on the site. Shared by the server and
 * the site.
 *
 *   GET     /                     the contests, newest first         anyone
 *   GET     /:id                  one contest, with the viewer's own entry and vote
 *   GET     /:id/entries          its entries, by page               anyone
 *   PUT     /:id/entry            send in or replace the own entry   signed in
 *   DELETE  /:id/entry            take it back                       signed in
 *   PUT     /:id/vote             vote, or move the vote             signed in
 *   DELETE  /:id/vote             take the vote back                 signed in
 *   POST    /admin                set up a contest                   mod
 *   PUT     /admin/:id            change one that is not finished    mod
 *   DELETE  /admin/:id            delete one nobody entered          mod
 *   POST    /admin/entries/:id/remove  take an entry out, with a reason  mod
 *   POST    /admin/:id/confirm    confirm the winner and use the art admin
 *
 * Voting opens the moment submissions close, so a contest has three dates and
 * always exactly one phase. The server's clock decides which.
 *
 * Import-free, so a page can read the rules without pulling in a schema.
 */

export const CONTESTS_PATH = "/api/contests";

/**
 * What a contest can be for. Each one has a place on the site its winner goes
 * to; a kind of art without such a place is not offered.
 */
export const CONTEST_TYPES = ["banner", "avatarFrame"] as const;
export type ContestType = (typeof CONTEST_TYPES)[number];

export const CONTEST_TYPE_LABEL: Record<ContestType, string> = {
	avatarFrame: "Avatar frame",
	banner: "Home page banner",
};

/** Where the winner's art goes, for players. */
export const CONTEST_PRIZE: Record<ContestType, string> = {
	avatarFrame:
		"The winning picture becomes an avatar frame in the shop, and the winner gets one.",
	banner: "The winning picture becomes the banner on the home page.",
};

export const CONTEST_PHASES = [
	"upcoming",
	"submissions",
	"voting",
	"finished",
] as const;
export type ContestPhase = (typeof CONTEST_PHASES)[number];

export const CONTEST_LIMITS = {
	/** The short description. */
	description: 500,
	/** Entries on one page of the gallery. */
	entriesPerPage: 24,
	/** An entry's title: also the name of the shop item. */
	entryTitle: 60,
	/** Contests on one page of the list. */
	perPage: 12,
	reasonMax: 500,
	reasonMin: 3,
	title: 100,
} as const;

interface PictureRule {
	/** Width over height, at most. */
	maxRatio: number;
	/** Width over height, at least. */
	minRatio: number;
	minWidth: number;
	/** The rule in words, above the upload button. */
	note: string;
}

/** The picture a type takes; a still one, like every upload of a design. */
export const CONTEST_PICTURE: Record<ContestType, PictureRule> = {
	avatarFrame: {
		maxRatio: 1.05,
		minRatio: 0.95,
		minWidth: 256,
		note: "A square picture, at least 256 pixels wide, with a see-through middle for the avatar.",
	},
	banner: {
		maxRatio: 4,
		minRatio: 1.5,
		minWidth: 1200,
		note: "A wide picture, at least 1200 pixels wide. The home page shows it at 16:7 and trims what sticks out.",
	},
};

/** Why a picture does not fit the contest, or null. */
export function contestPictureProblem(
	type: ContestType,
	picture: { height: number; width: number }
): string | null {
	const rule = CONTEST_PICTURE[type];
	if (picture.width < rule.minWidth) {
		return `This picture is ${picture.width} pixels wide. It has to be at least ${rule.minWidth}.`;
	}
	const ratio = picture.width / picture.height;
	if (ratio >= rule.minRatio && ratio <= rule.maxRatio) {
		return null;
	}
	return type === "avatarFrame"
		? "The picture has to be square."
		: "The picture has to be wide: 16:7 fits best.";
}

export const CONTEST_ERROR_CODES = {
	/** The winner is confirmed already. */
	confirmed: "CONTEST_CONFIRMED",
	/** No such entry, or it was removed. */
	entryNotFound: "CONTEST_ENTRY_NOT_FOUND",
	/** The picture does not fit, moves, is gone or is another player's. */
	entryPicture: "CONTEST_ENTRY_PICTURE",
	/** Players entered: the contest cannot be deleted, nor change its type. */
	hasEntries: "CONTEST_HAS_ENTRIES",
	/** Another entry leads than the one staff looked at. */
	leaderChanged: "CONTEST_LEADER_CHANGED",
	/** Nobody entered, or every entry was removed. */
	noEntries: "CONTEST_NO_ENTRIES",
	notFinished: "CONTEST_NOT_FINISHED",
	notFound: "CONTEST_NOT_FOUND",
	/** The finished contest is on record and stays as it is. */
	over: "CONTEST_OVER",
	ownEntry: "CONTEST_OWN_ENTRY",
	/** Outside the submission window. */
	submissionsClosed: "CONTEST_SUBMISSIONS_CLOSED",
	/** Outside the voting window. */
	votingClosed: "CONTEST_VOTING_CLOSED",
	/** Voting is open: the earlier dates are fixed. */
	votingStarted: "CONTEST_VOTING_STARTED",
} as const;

export interface ContestDates {
	submissionsStartAt: Date | string;
	votingEndsAt: Date | string;
	/** Submissions close at this moment too. */
	votingStartsAt: Date | string;
}

/** A phase holds from its first moment up to, not including, the next one. */
export function contestPhase(
	dates: ContestDates,
	now: Date = new Date()
): ContestPhase {
	const at = now.getTime();
	if (at < new Date(dates.submissionsStartAt).getTime()) {
		return "upcoming";
	}
	if (at < new Date(dates.votingStartsAt).getTime()) {
		return "submissions";
	}
	return at < new Date(dates.votingEndsAt).getTime() ? "voting" : "finished";
}
