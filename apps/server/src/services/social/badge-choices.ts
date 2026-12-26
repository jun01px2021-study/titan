// What other players see of a staff or contributor role (#1242): a player may
// hide their admin level and their contributor level (Settings > Privacy >
// Badges), and staff may go undercover (no staff tag, admin badge or chat
// icon anywhere). The player themselves and staff viewers still see it all;
// staff tools and moderation logs read the real role, never these.
// The game side is ../game/core/chat-icons.ts. The donor level (#676) rides
// along: its level only, never the total given. So do the Hero, YouTube and
// Twitch levels (#1431).
import type { AdminBadge } from "@hype/contracts/admin-xp";
import type { DonorLevel } from "@hype/contracts/donor-levels";
import type { mongoose } from "@hype/db";

import { profileAdminBadge } from "../admin-xp/badge";
import type { BadgeChoices } from "../game/core/chat-icons";
import { donorLevelOf } from "../titles/donor-level-titles";
import { handSetLevelsOf } from "../titles/role-level-rows";
import { type ShownRoleLevel, shownRoleLevelsOf } from "../titles/role-levels";
import type { ProfileLinksView } from "./profile-links";
import { isModerator, type Viewer } from "./viewer";

/** Profile fields to select for `BadgeChoices` (with the rest of `settings`). */
export const BADGE_CHOICE_FIELDS =
	"settings.hideAdminLevel settings.hideContributorLevel settings.undercover";

/** A Profile's `settings` as read with BADGE_CHOICE_FIELDS. */
export type BadgeChoicesSource = { settings?: BadgeChoices | null } | null;

/** True when a staff member hides their staff tag (undercover). */
export const isUndercover = (profile: BadgeChoicesSource | undefined) =>
	Boolean(profile?.settings?.undercover);

/** The donor level (#676) and the Hero, YouTube and Twitch levels (#1431). */
export interface LevelBadges {
	donor: DonorLevel | null;
	roleLevels: ShownRoleLevel[];
}

/**
 * The levels of a loaded profile, shown to everyone as the donor medals' tier
 * is. They need nothing from the rest of the profile view, so both are read
 * at once, and what staff set by hand is read once for all roles (#1459).
 */
export async function levelBadgesOf(profile: {
	steamId: string;
	userId: mongoose.Types.ObjectId;
}): Promise<LevelBadges> {
	const userId = String(profile.userId);
	const loaded = {
		byHand: handSetLevelsOf(profile.userId),
		steamId: profile.steamId,
	};
	const [donor, roleLevels] = await Promise.all([
		// A failed read leaves the chip out, never the profile.
		donorLevelOf(userId, loaded).catch(() => null),
		shownRoleLevelsOf(userId, loaded).catch(() => []),
	]);
	return { donor, roleLevels };
}

export interface RoleBadges {
	adminBadge: AdminBadge | null;
	contributor: ProfileLinksView["contributor"];
}

/**
 * The admin badge and Contributor badge of a profile as this viewer sees
 * them: without the admin badge when hidden or undercover, and without the
 * contributor level when hidden (the Contributor badge itself stays, it
 * names public GitHub work). `choices`: the `settings` of the profile.
 */
export async function shownRoleBadges(input: {
	choices: BadgeChoices | null | undefined;
	contributor: ProfileLinksView["contributor"];
	role: string | null | undefined;
	userId: string;
	viewer: Viewer | null;
}): Promise<RoleBadges> {
	const { contributor, role, userId, viewer } = input;
	const seesAll = viewer?.id === userId || isModerator(viewer);
	const choices = seesAll ? null : input.choices;
	const hideAdmin = Boolean(choices?.undercover || choices?.hideAdminLevel);
	return {
		adminBadge: hideAdmin ? null : await profileAdminBadge(userId, role),
		contributor:
			contributor && choices?.hideContributorLevel
				? { ...contributor, level: null }
				: contributor,
	};
}
