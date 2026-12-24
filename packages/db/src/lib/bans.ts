// What an active ban is, in one place. A `Ban` row is active while it is
// not revoked and is permanent or not yet expired (legacy rule: length = 0,
// or date + length > now). Website bans, in-game bans, the sign-in mirror and
// the transfer refusal (apps/server services/core/bans.ts) all read this.
//
// A ban can be limited to some game servers (`servers`, ./server-scope.ts).
// The website (sign-in mirror, trading, transfers) only counts bans for every
// server; a game server counts the bans that cover it.
import type { ClientSession, Types } from "mongoose";

import { UserModel } from "../models/auth.model";
import { BanModel } from "../models/core";
import {
	allServersFilter,
	onServerFilter,
	type ScopedServer,
} from "./server-scope";

type Id = string | Types.ObjectId;

/**
 * Which bans count: `site` (default) only bans for every server, `any` every
 * active row whatever its scope (lifting, reviews), or the bans that cover
 * one game server.
 */
export type BanScope = "site" | "any" | ScopedServer;

const scopeClause = (scope: BanScope) => {
	if (scope === "any") {
		return [];
	}
	return [scope === "site" ? allServersFilter() : onServerFilter(scope)];
};

/** Filter of the active ban rows of one SteamID64 or of several. */
export const activeBanFilter = (
	steamId: string | { $in: string[] },
	now: Date,
	scope: BanScope = "site"
) => ({
	$and: [
		{ $or: [{ permanent: true }, { expiresAt: { $gt: now } }] },
		...scopeClause(scope),
	],
	revokedAt: { $exists: false },
	steamId,
});

export interface ActiveBanRow {
	_id: Types.ObjectId;
	createdAt: Date;
	expiresAt?: Date | null;
	legacyId?: number | string | null;
	permanent: boolean;
	reason: string;
	servers?: string[] | null;
	steamId: string;
}

/** The ban that keeps a player out longest: a permanent one, else the latest expiry. */
export async function longestActiveBan(
	steamId: string,
	now: Date,
	session?: ClientSession | null,
	scope: BanScope = "site"
): Promise<ActiveBanRow | null> {
	const [row] = await BanModel.find(
		activeBanFilter(steamId, now, scope),
		null,
		session ? { session } : {}
	)
		.sort([
			["permanent", -1],
			["expiresAt", -1],
		])
		.limit(1)
		.lean<ActiveBanRow[]>();
	return row ?? null;
}

/**
 * True while the Better Auth mirror on a user says "banned", and always for an
 * account a player was moved away from (`movedAt`, #246): that lock does not
 * depend on the mirror, so nothing that clears a ban opens the account.
 */
export const userMirrorBanned = (
	user: {
		banExpires?: Date | null;
		banned?: boolean | null;
		movedAt?: Date | null;
	},
	now: Date
): boolean =>
	Boolean(user.movedAt) ||
	(user.banned === true &&
		!(user.banExpires && user.banExpires.getTime() <= now.getTime()));

/**
 * Raise the Better Auth mirror (`User.banned/banReason/banExpires`, what the
 * sign-in check reads) to a ban, unless the user already carries one that
 * lasts at least as long. Never shortens and never clears. Returns true when
 * the user document was changed.
 */
export async function raiseUserBan(
	userId: Id,
	ban: { expiresAt: Date | null; reason: string },
	now: Date,
	session?: ClientSession | null
): Promise<boolean> {
	const opts = session ? { session } : {};
	const user = await UserModel.findById(
		userId,
		{ banExpires: 1, banned: 1 },
		opts
	).lean<{ banExpires?: Date | null; banned?: boolean | null }>();
	if (!user) {
		return false;
	}
	const current = user.banned ? (user.banExpires ?? null) : undefined;
	const keepCurrent =
		current === null ||
		(current !== undefined &&
			ban.expiresAt !== null &&
			current.getTime() >= ban.expiresAt.getTime());
	if (keepCurrent) {
		return false;
	}
	await UserModel.updateOne(
		{ _id: userId },
		{
			$set: {
				banExpires: ban.expiresAt,
				banned: true,
				banReason: ban.reason,
				updatedAt: now,
			},
		},
		opts
	);
	return true;
}

/**
 * Copy the longest active `Ban` row of a SteamID64 onto its user. A ban can
 * exist before the user does (an in-game ban of a player who never signed in,
 * an imported legacy ban), so every sign-in calls this before the session is
 * created: the Better Auth ban check then refuses it. Returns true when the
 * player is banned.
 */
export async function mirrorSteamBan(
	userId: Id,
	steamId: string,
	now = new Date()
): Promise<boolean> {
	const row = await longestActiveBan(steamId, now);
	if (!row) {
		return false;
	}
	await raiseUserBan(
		userId,
		{
			expiresAt: row.permanent ? null : (row.expiresAt ?? null),
			reason: row.reason,
		},
		now
	);
	return true;
}
