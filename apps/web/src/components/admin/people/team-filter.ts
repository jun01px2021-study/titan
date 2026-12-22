/** Search and order of the team page. The team is loaded whole, so both run in the browser. */
import { highestRole, type Role } from "@hype/auth/role-rank";
import type { TeamMember } from "@hype/contracts/staff-people";

import { roleEnd } from "./people-format";

export const TEAM_SORTS = ["role", "xp", "today", "name", "ends"] as const;
export type TeamSort = (typeof TEAM_SORTS)[number];

const SORT_OPTIONS: { label: string; value: TeamSort }[] = [
	{ label: "Role", value: "role" },
	{ label: "Most XP", value: "xp" },
	{ label: "Most XP today", value: "today" },
	{ label: "Name A to Z", value: "name" },
	{ label: "Ending soonest", value: "ends" },
];

/** The orders a viewer can pick: when a role ends is for who manages roles. */
export const teamSortOptions = (canManage: boolean) =>
	SORT_OPTIONS.filter((o) => canManage || o.value !== "ends");

export const teamSortOf = (value: string, canManage: boolean): TeamSort =>
	teamSortOptions(canManage).find((o) => o.value === value)?.value ?? "role";

/** Staff roles, highest first, with the heading of each one's list. */
const TEAM_ROLES = [
	{ label: "Owners", value: "root" },
	{ label: "Admins", value: "admin" },
	{ label: "Moderators", value: "mod" },
] as const;
export type TeamRole = "all" | (typeof TEAM_ROLES)[number]["value"];

/** The role filter with counts: everyone, then only the roles somebody has. */
export function teamRoleOptions(members: TeamMember[]) {
	const options: { count: number; label: string; value: TeamRole }[] = [
		{ count: members.length, label: "All staff", value: "all" },
	];
	for (const role of TEAM_ROLES) {
		const count = members.filter(
			(m) => highestRole(m.role) === role.value
		).length;
		if (count > 0) {
			options.push({ ...role, count });
		}
	}
	return options;
}

/** Words a role can be found by ("owner" finds root, "moderator" finds mod). */
const ROLE_WORDS: Record<string, string> = {
	admin: "admin admins",
	mod: "mod moderator moderators",
	root: "root owner owners",
};

// BigInt() calls, not literals: the web app compiles to ES2017.
const STEAM_ID64_BASE = BigInt("76561197960265728");
const STEAM3_RE = /^\[?U:1:(\d{1,10})\]?$/i;
const STEAM2_RE = /^STEAM_[0-5]:([01]):(\d{1,10})$/i;
const SPACES_RE = /\s+/;

/** "[U:1:39738593]" or "STEAM_0:1:19869296" → SteamID64; anything else → null. */
export function steamId64From(text: string): string | null {
	const value = text.trim();
	const steam3 = STEAM3_RE.exec(value);
	if (steam3) {
		return String(STEAM_ID64_BASE + BigInt(steam3[1] ?? "0"));
	}
	const steam2 = STEAM2_RE.exec(value);
	if (steam2) {
		const account =
			BigInt(steam2[2] ?? "0") * BigInt(2) + BigInt(steam2[1] ?? "0");
		return String(STEAM_ID64_BASE + account);
	}
	return null;
}

/**
 * Members matching a search: every word must be found in the name, the
 * nickname, the SteamID64 or the role. A whole SteamID in another format
 * ("[U:1:…]", "STEAM_0:…") finds its player too. Empty search keeps everyone.
 * `role` leaves only the staff members with that role.
 */
export function filterTeam(
	everyone: TeamMember[],
	search: string,
	role: TeamRole = "all"
): TeamMember[] {
	const members =
		role === "all"
			? everyone
			: everyone.filter((m) => highestRole(m.role) === role);
	const text = search.trim().toLowerCase();
	if (!text) {
		return members;
	}
	const steamId = steamId64From(text);
	if (steamId) {
		return members.filter((m) => m.steamId === steamId);
	}
	const words = text.split(SPACES_RE);
	return members.filter((m) => {
		const haystack = [
			m.name,
			m.grant?.nickname ?? "",
			m.steamId,
			...m.role.split(",").map((r) => ROLE_WORDS[r.trim()] ?? r),
		]
			.join(" ")
			.toLowerCase();
		return words.every((word) => haystack.includes(word));
	});
}

const byName = new Intl.Collator("en", { sensitivity: "base" });

const RANK: Record<Role, number> = { admin: 1, mod: 2, root: 0, user: 3 };

/** The value each order goes by, smallest first; ties go by name. */
const SORT_VALUE: Record<TeamSort, (member: TeamMember) => number> = {
	ends: ({ grant }) =>
		grant?.expiresAt && roleEnd(grant.expiresAt).kind !== "permanent"
			? new Date(grant.expiresAt).getTime()
			: Number.MAX_SAFE_INTEGER,
	name: () => 0,
	role: (m) => RANK[highestRole(m.role)],
	today: (m) => -m.today.xp,
	xp: (m) => -m.xp,
};

/** A new array in the chosen order. "ends": soonest first, permanent roles last. */
export function sortTeam(members: TeamMember[], sort: TeamSort): TeamMember[] {
	const keyOf = SORT_VALUE[sort];
	return members.toSorted(
		(a, b) =>
			keyOf(a) - keyOf(b) ||
			byName.compare(a.name, b.name) ||
			a.id.localeCompare(b.id)
	);
}
