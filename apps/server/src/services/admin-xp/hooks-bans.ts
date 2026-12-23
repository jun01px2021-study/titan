// Admin XP hooks for bans (#1164). Called after the moderation transaction
// commits; never throws (./ledger.ts `…Safely`).
//
// - A ban (website or in game) pays its issuer once per Ban row.
// - A ban lifted by a staff vote, an appeal or a root decision takes the XP
//   back, however old the ban is.
// - A direct unban takes it back when someone else lifts it within 24 h, or
//   when the issuer lifts their own ban within 10 minutes.
// - A decided appeal pays every staff member who voted on it, and whoever
//   decided it alone when it was not about their own ban.
import {
	ADMIN_XP_OVERTURN_MS,
	ADMIN_XP_SELF_UNDO_MS,
} from "@hype/contracts/admin-xp";
import type { mongoose } from "@hype/db";

import type { LiftedBan } from "../admin/ban-lift";
import { grantAdminXpSafely, takeBackAdminXpSafely } from "./ledger";

type Id = string | mongoose.Types.ObjectId;

export interface BanXpInput {
	actorId: Id;
	at: Date;
	banId: string;
	/** Who was banned, for the audit line, e.g. `"7656…" (Name)`. */
	label: string;
	target: { steamId: string | null; userId?: Id | null };
	where?: string;
}

/** Pay the issuer of a new Ban row. */
export async function adminXpForBan(input: BanXpInput): Promise<void> {
	await grantAdminXpSafely({
		at: input.at,
		reason: `banned ${input.label}`,
		source: "ban",
		sourceId: input.banId,
		target: input.target,
		userId: input.actorId,
		where: input.where,
	});
}

export interface LiftHow {
	/** Who lifted the bans (null: the system). */
	byId: Id | null;
	/** Lifted by a staff vote, an appeal or a root decision on a case. */
	review: boolean;
}

/** Why a lift takes the ban's XP back, or null when it keeps it. */
export function liftTakesBack(
	ban: LiftedBan,
	how: LiftHow,
	now: Date
): string | null {
	if (how.review) {
		return "ban lifted on appeal or review";
	}
	const age = now.getTime() - ban.createdAt.getTime();
	const own =
		ban.bannedById !== null &&
		how.byId !== null &&
		String(ban.bannedById) === String(how.byId);
	if (own) {
		return age <= ADMIN_XP_SELF_UNDO_MS
			? "own ban lifted within 10 minutes"
			: null;
	}
	return age <= ADMIN_XP_OVERTURN_MS
		? "ban lifted by other staff within 24 hours"
		: null;
}

/** Take back the XP of the lifted Ban rows the rules say to. */
export async function adminXpBansLifted(
	lifted: readonly LiftedBan[],
	how: LiftHow,
	now: Date
): Promise<void> {
	await Promise.all(
		lifted.map((ban) => {
			const reason = liftTakesBack(ban, how, now);
			return reason
				? takeBackAdminXpSafely({
						at: now,
						reason,
						source: "ban",
						sourceId: ban.id,
					})
				: null;
		})
	);
}

/** What the game event context gives the in-game hooks. */
export interface GameXpCtx {
	afterCommit: (fn: () => Promise<void> | void) => void;
	occurredAt: Date;
	server: { name: string };
}

/** An in-game ban (`admin.ban`): pay the issuer after the event commits. */
export function gameBanXp(
	ctx: GameXpCtx,
	ban: Omit<BanXpInput, "at" | "where">
): void {
	ctx.afterCommit(() =>
		adminXpForBan({ ...ban, at: ctx.occurredAt, where: ctx.server.name })
	);
}

/** An in-game unban (`admin.unban`) lifts the actor's own bans only. */
export function gameUnbanXp(
	ctx: GameXpCtx,
	actorId: Id,
	own: readonly { _id: unknown; createdAt: Date }[]
): void {
	const lifted = own.map((b) => ({
		bannedById: actorId,
		createdAt: b.createdAt,
		id: String(b._id),
	}));
	ctx.afterCommit(() =>
		adminXpBansLifted(lifted, { byId: actorId, review: false }, ctx.occurredAt)
	);
}

export interface AppealXpInput {
	at: Date;
	caseId: string;
	/** Who decided it without the vote (root, or staff on their own). */
	deciderId: Id | null;
	outcome: "lifted" | "shortened" | "upheld";
	player: { name: string; steamId: string | null; userId: Id };
	voterIds: readonly Id[];
}

/** Pay each voter (and whoever decided it alone) of a decided appeal. */
export async function adminXpForAppeal(input: AppealXpInput): Promise<void> {
	const ids = new Map<string, Id>();
	for (const id of [...input.voterIds, input.deciderId]) {
		if (id) {
			ids.set(String(id), id);
		}
	}
	await Promise.all(
		[...ids].map(([key, userId]) =>
			grantAdminXpSafely({
				at: input.at,
				reason: `decided the ban appeal of ${input.player.name} (${input.outcome})`,
				source: "appeal",
				sourceId: `${input.caseId}:${key}`,
				target: { steamId: input.player.steamId, userId: input.player.userId },
				userId,
			})
		)
	);
}
