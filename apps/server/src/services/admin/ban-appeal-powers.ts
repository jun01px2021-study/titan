// Who may decide a ban appeal (#1629): the same answer for the page and for the
// writes in ./ban-appeal-admin.ts and ./ban-appeal-decide.ts.
import type { AdminBanAppealDetail } from "@hype/contracts/admin-ban-appeals";
import type { mongoose } from "@hype/db";

import type { AppealRow } from "../support/ban-appeal-store";
import type { ActiveBanRow, ReviewTarget } from "./ban-review-cases";
import type { StaffActor } from "./logs";

type Id = string | mongoose.Types.ObjectId;

/** The acting staff member, with their role. */
export type AppealStaff = StaffActor & { role: string; root: boolean };

export const viewerOf = (actor: AppealStaff): AppealViewer => ({
	id: actor.id,
	root: actor.root,
});

/** The player of an appeal, the way the ban cases name one. */
export const appealTarget = (appeal: AppealRow): ReviewTarget => ({
	id: appeal.userId,
	label: appeal.playerName || String(appeal.steamId ?? appeal.userId),
	steamId: appeal.steamId ?? null,
});

export interface AppealViewer {
	id: Id;
	/** Root decides over a running vote and any ban. */
	root: boolean;
}

export interface AppealState {
	/** The player's bans that hold now. */
	bans: readonly Pick<ActiveBanRow, "bannedById">[];
	open: boolean;
	userId: Id;
	/** A staff vote is running on the player. */
	voteOpen: boolean;
}

const yes = (text: string | null = null) => ({ ok: true, text });
const no = (text: string) => ({ ok: false, text });

const VOTE_RUNS =
	"A staff vote decides this appeal. Vote on it, or ask root to decide.";
const ENDS_VOTE = "This ends the staff vote that is running.";

/** Some of the player's bans were given by someone else (or by the site). */
export const hasOthersBans = (
	bans: AppealState["bans"],
	staffId: Id
): boolean =>
	bans.some((b) => !b.bannedById || String(b.bannedById) !== String(staffId));

/**
 * The decisions a staff member can take on an appeal, the same rules as
 * lifting a ban (./ban-unban.ts): root always, whoever gave every ban of the
 * player may lift or shorten it, and anyone else goes through a staff vote.
 */
export function appealPowers(
	state: AppealState,
	viewer: AppealViewer
): AdminBanAppealDetail["can"] {
	if (!state.open) {
		const done = no("This appeal is decided. Reopen it to change that.");
		return { accept: done, deny: done, reply: done, shorten: done };
	}
	if (String(state.userId) === String(viewer.id)) {
		const own = no("This is your own appeal.");
		return { accept: own, deny: own, reply: own, shorten: own };
	}
	const banned = state.bans.length > 0;
	const others = hasOthersBans(state.bans, viewer.id);
	const vote = state.voteOpen ? ENDS_VOTE : null;
	let accept = yes(banned ? vote : "The player is not banned any more.");
	let deny = yes(vote);
	let shorten = yes(vote);
	if (!viewer.root) {
		if (state.voteOpen) {
			accept = others ? no(VOTE_RUNS) : yes(vote);
			deny = no(VOTE_RUNS);
		} else if (others) {
			accept = yes("Someone else gave this ban, so staff vote on it first.");
		} else if (banned) {
			deny = no("You gave this ban, so someone else decides to keep it.");
		}
		if (others) {
			shorten = no("Only root, or whoever gave the ban, can shorten it.");
		}
	}
	if (!banned) {
		shorten = no("The player is not banned any more.");
	}
	const reply = yes(
		banned
			? null
			: "The player is not banned any more: they read your reply, but can't answer it."
	);
	return { accept, deny, reply, shorten };
}
