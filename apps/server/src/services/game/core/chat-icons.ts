// The role icons before a player's name in game chat (`profile.chatIcons`,
// #1241) and the admin badge the game shows (`profile.adminBadge`), after the
// player's own choices (#1242). Titles are no longer a chat tag; they float
// over the head (#945).
//
// Staff wear their admin rank's icon (a star in the rank's colour, sparkles
// from Marshal up), or the plain staff star (Admin red, Mod blue) without
// admin XP or with their admin level hidden. A contributor whose Contributor
// badge shows (GitHub link shown and the title worn, #676) wears their level's
// icon, or the level 1 icon with the level hidden. Undercover staff wear
// neither and send no admin badge.
import { highestRole } from "@hype/auth";
import type { AdminRank } from "@hype/contracts/admin-xp";
import type { mongoose } from "@hype/db";
import type { ProfileSection } from "@hype/game-contract";

import { logEvent } from "../../../lib/request-log";
import { profileLinksOf } from "../../social/profile-links";
import {
	type GameAdminBadge,
	NO_GAME_ADMIN_BADGE,
} from "../../titles/game-tag";

type ChatIconParts = ProfileSection["chatIcons"]["staff"];

const part = (glyph: string, color: string) => ({ color, glyph });

// The chat icons of the level badges, as Designer 2 drew them for #1240 in
// packages/contracts/src/level-badges.ts (ADMIN_RANK_BADGES and
// CONTRIBUTOR_LEVEL_BADGES `chat`). Read them from there once it is on main.
const ADMIN_RANK_ICONS: Record<AdminRank, ChatIconParts> = {
	marshal: [part("★", "C2621A"), part("✧", "C2DEE1")],
	overseer: [part("✧", "AFE0F7"), part("★", "A774F2"), part("✧", "AFE0F7")],
	paragon: [part("✦", "3CB4F2"), part("★", "E0B341"), part("✦", "3CB4F2")],
	recruit: [part("★", "9CA3AF")],
	sentinel: [part("★", "0F9488")],
	warden: [part("★", "2B7FD0")],
};

/** Contributor levels 1 to 5, index 0 is level 1. */
const CONTRIBUTOR_ICONS: readonly ChatIconParts[] = [
	[part("☆", "EB2B2B")],
	[part("★", "EB2B2B")],
	[part("★", "EB2B2B"), part("✧", "EFCA61")],
	[part("✧", "C2DEE1"), part("★", "EB2B2B"), part("✧", "C2DEE1")],
	[part("✦", "AFE0F7"), part("★", "EB2B2B"), part("✦", "AFE0F7")],
];

/** The staff star without an admin rank, in the old chat's role colours. */
const STAFF_ROLE_ICONS = {
	admin: [part("★", "EB2B2B")],
	mod: [part("★", "4169E1")],
} satisfies Record<string, ChatIconParts>;

/** What a player chose to hide (Settings > Privacy > Badges, #1242). */
export interface BadgeChoices {
	hideAdminLevel?: boolean | null;
	hideContributorLevel?: boolean | null;
	undercover?: boolean | null;
}

export interface GameRoleBadges {
	adminBadge: GameAdminBadge;
	chatIcons: ProfileSection["chatIcons"];
}

const isAdminRank = (rank: string): rank is AdminRank =>
	Object.hasOwn(ADMIN_RANK_ICONS, rank);

/**
 * The contributor level whose icon a player wears: 1 to 5, 1 for a badge
 * from commits alone, 0 when the profile shows no Contributor badge or the
 * accounts could not be read (the profile section still loads).
 */
export async function contributorLevelOf(
	userId: mongoose.Types.ObjectId
): Promise<number> {
	const links = await profileLinksOf(userId).catch((error: unknown) => {
		logEvent("warn", { action: "game.chat_icons_failed" }, error);
		return null;
	});
	const contributor = links?.contributor;
	if (!contributor) {
		return 0;
	}
	return Math.min(5, Math.max(1, contributor.level?.level ?? 1));
}

/** The staff icon: the admin rank's, else the role's star, [] for players. */
function staffIconOf(
	role: string | null | undefined,
	badge: GameAdminBadge
): ChatIconParts {
	if (isAdminRank(badge.rank)) {
		return ADMIN_RANK_ICONS[badge.rank];
	}
	const rank = highestRole(role);
	if (rank === "admin" || rank === "root") {
		return STAFF_ROLE_ICONS.admin;
	}
	return rank === "mod" ? STAFF_ROLE_ICONS.mod : [];
}

/** The icons and admin badge other players see in game. */
export function gameRoleBadges(input: {
	adminBadge: GameAdminBadge;
	choices: BadgeChoices | null | undefined;
	contributorLevel: number;
	role: string | null | undefined;
}): GameRoleBadges {
	const { choices, contributorLevel } = input;
	if (choices?.undercover) {
		return {
			adminBadge: NO_GAME_ADMIN_BADGE,
			chatIcons: { contributor: [], staff: [] },
		};
	}
	const adminBadge = choices?.hideAdminLevel
		? NO_GAME_ADMIN_BADGE
		: input.adminBadge;
	const level = choices?.hideContributorLevel
		? Math.min(1, contributorLevel)
		: Math.min(5, contributorLevel);
	return {
		adminBadge,
		chatIcons: {
			contributor: level > 0 ? (CONTRIBUTOR_ICONS[level - 1] ?? []) : [],
			staff: staffIconOf(input.role, adminBadge),
		},
	};
}
