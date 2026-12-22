"use client";

import { adminXpForLevel } from "@hype/contracts/admin-xp";
import type { TeamGrant, TeamMember } from "@hype/contracts/staff-people";

import { StaffTime } from "@/components/admin/kit/staff-time";
import { StatusPill } from "@/components/admin/kit/status-pill";
import { LevelBar } from "@/components/admin-xp/level-bar";
import { AdminRankBadge } from "@/components/admin-xp/rank-badge";

import { dayCount, roleEnd } from "./people-format";
import { scopeText } from "./server-scope";
import { useServerChoices } from "./server-scope-picker";
import { immunitySummary, staffFlagsSummary } from "./sourcemod-flags";

/*
 * What the Team table (#1333) says about one staff member. The table's cells
 * and the phone's cards draw the same parts.
 */

/** Rank and level, with the way to the next level. */
export function TeamLevel({ member }: { member: TeamMember }) {
	const { level, nextLevelXp, rank, rankName, xp } = member;
	return (
		<span className="block space-y-1.5">
			<AdminRankBadge badge={{ level, rank, rankName }} />
			<LevelBar
				from={adminXpForLevel(level)}
				label={`XP toward level ${level + 1}`}
				to={nextLevelXp}
				xp={xp}
			/>
		</span>
	);
}

/** When the role ends: "Permanent", or the UTC date with the days left. */
export function RoleEnds({ expiresAt }: { expiresAt: string | null }) {
	const end = roleEnd(expiresAt);
	if (end.kind === "permanent") {
		return <span>Permanent</span>;
	}
	return (
		<div className="space-y-1">
			<StaffTime date={expiresAt} dateOnly relative={false} />
			{end.kind === "soon" ? (
				<StatusPill tone="wait">Ends in {dayCount(end.daysLeft)}</StatusPill>
			) : null}
			{end.kind === "later" ? (
				<span className="block text-muted-foreground text-xs">
					{dayCount(end.daysLeft)} left
				</span>
			) : null}
			{end.kind === "ended" ? <StatusPill>Ended</StatusPill> : null}
		</div>
	);
}

/**
 * What the flags allow in words, with the raw string and the servers
 * underneath. `short` (the table) keeps a long list to two lines; pointing at
 * it, or editing the role, shows all of it.
 */
export function GameRights({
	flags,
	servers,
	short = false,
}: Pick<TeamGrant, "flags" | "servers"> & { short?: boolean }) {
	const choices = useServerChoices();
	if (!flags) {
		return (
			<span className="text-muted-foreground">
				No game server flags on record
			</span>
		);
	}
	const immunity = immunitySummary(flags);
	const rights = staffFlagsSummary(flags);
	return (
		<div className="max-w-md whitespace-normal">
			<p
				className={short ? "line-clamp-2" : undefined}
				title={short ? rights : undefined}
			>
				{rights}
			</p>
			<p
				className="text-muted-foreground text-xs tabular-nums"
				title={immunity ?? undefined}
			>
				Flags {flags} on {scopeText(servers, choices.data).toLowerCase()}
			</p>
		</div>
	);
}

/** Two-step sign-in (#484): set up or not. */
export function TwoStep({ on }: { on: boolean }) {
	return (
		<StatusPill tone={on ? "good" : "wait"}>{on ? "Yes" : "No"}</StatusPill>
	);
}

/** The line under the name: "You", or the nickname in the game and the SteamID. */
export function memberSub(member: TeamMember, viewerId: string): string {
	if (member.id === viewerId) {
		return `You · ${member.steamId}`;
	}
	const nickname = member.grant?.nickname.trim();
	return nickname && nickname !== member.name
		? `Known as ${nickname} · ${member.steamId}`
		: member.steamId;
}
