// MOTD single sign-on (ARCHITECTURE.md §9.5): the most sensitive endpoint,
// because it turns a server token into a web session. Rules:
// - capability `sso` (official servers only; enforced by the route);
// - the player has an open session on the CALLING server seen < 2 min ago;
// - never for a user with role >= mod;
// - at most one token per steamId per 30 s; TTL 60 s; single use;
// - the minted Better Auth session is scoped (`game-motd`, 2 h, read-only
//   allow-list in `lib/http.ts`);
// - only for the account already linked to that SteamID (`user.steamId`),
//   checked when the token is made and again when it is used. Nothing here
//   creates an account or links a SteamID;
// - every refusal is logged (`motd.signin.refused`); the token never is;
// - a token is bound to the server key that made it: when that key is
//   revoked, or the server is suspended, disabled or loses `sso`, its open
//   tokens stop at once (checked in MongoDB at every landing).
import { createHash, createHmac, randomBytes } from "node:crypto";

import { hasRole } from "@hype/auth";
import {
	GameMotdTokenModel,
	GamePresenceModel,
	GameServerModel,
	RoleGrantModel,
	UserModel,
} from "@hype/db";

import { ENV } from "../../../env.server";
import { logEvent } from "../../../lib/request-log";
import { getActiveBan } from "../../core/bans";
import { isGrantActive, roleFromFlags } from "../../core/roles";
import { hashServerToken } from "../../servers/tokens";
import { GameRejection } from "./errors";
import { hasCapability, toServerCtx } from "./trust";
import type { GameServerCtx } from "./types";

export const MOTD_TOKEN_TTL_SECONDS = 60;
export const MOTD_TOKEN_COOLDOWN_SECONDS = 30;
export const MOTD_PRESENCE_FRESH_SECONDS = 120;
export const MOTD_SESSION_SECONDS = 2 * 3600;

const hashToken = (token: string) =>
	createHash("sha256").update(token).digest("hex");

/** Allow-listed relative redirect targets after the exchange. */
const REDIRECT_RE = /^\/(?!\/)[A-Za-z0-9/_\-.?=&%]{0,200}$/;

export function safeRedirect(path: string | undefined | null): string {
	if (!(path && REDIRECT_RE.test(path)) || path.includes("..")) {
		return "/";
	}
	return path;
}

export type MotdRefusal =
	| "banned"
	| "ip_limited"
	| "no_account"
	| "not_present"
	| "rate_limited"
	| "server"
	| "staff"
	| "steam_mismatch"
	| "unknown_or_used";

/** Log one refused sign-in (never the token itself). */
export function logMotdRefusal(
	reason: MotdRefusal,
	fields: { serverId?: unknown; steamId?: string } = {}
): void {
	logEvent("warn", {
		action: "motd.signin.refused",
		reason,
		...(fields.serverId ? { serverId: String(fields.serverId) } : {}),
		...(fields.steamId ? { steamId: fields.steamId } : {}),
	});
}

interface MotdAccount {
	banned?: boolean;
	role?: string;
	steamId?: string | null;
}

/** Why `user` may not sign in as `steamId` through the MOTD, or null. */
export function motdAccountRefusal(
	user: MotdAccount | null,
	steamId: string
): MotdRefusal | null {
	if (!user) {
		return "no_account";
	}
	if (user.steamId !== steamId) {
		return "steam_mismatch";
	}
	if (user.banned) {
		return "banned";
	}
	if (hasRole(user.role ?? "user", "mod")) {
		return "staff";
	}
	return null;
}

/**
 * Why the account `userId` may not sign in as `steamId`, or null. Bans and
 * staff grants are also read at their source: they reach `User.banned` and
 * `User.role` at a Steam sign-in, which a player first seen in game never had.
 */
export async function checkMotdAccount(
	userId: unknown,
	steamId: string,
	now = new Date()
): Promise<MotdRefusal | null> {
	const user = await UserModel.findById(userId)
		.select("role banned steamId")
		.lean<MotdAccount>();
	const refusal = motdAccountRefusal(user, steamId);
	if (refusal) {
		return refusal;
	}
	const [ban, grant] = await Promise.all([
		getActiveBan(steamId, now),
		RoleGrantModel.findOne({ steamId }).select("expiresAt flags").lean(),
	]);
	if (ban) {
		return "banned";
	}
	if (
		grant &&
		isGrantActive(grant, now) &&
		hasRole(roleFromFlags(grant.flags), "mod")
	) {
		return "staff";
	}
	return null;
}

const ACCOUNT_REJECTIONS: Record<
	string,
	[code: string, message: string, status: 403 | 404]
> = {
	banned: ["FORBIDDEN", "User cannot sign in", 403],
	no_account: ["NO_ACCOUNT", "No account is linked to this SteamID", 404],
	staff: ["ROLE", "Staff accounts must sign in with Steam", 403],
	steam_mismatch: ["NO_ACCOUNT", "No account is linked to this SteamID", 404],
};

/** sha256 of the request's `Authorization: Bearer` server key (as on `GameServer.apiKeyHash`). */
export function serverKeyHashOf(authorization: string | undefined): string {
	const header = authorization ?? "";
	return hashServerToken(
		header.startsWith("Bearer ") ? header.slice(7).trim() : ""
	);
}

/**
 * Whether the server that made a token may still sign players in: its row is
 * enabled, the key that made the token is still accepted (the current one, or
 * the previous one inside its rotation grace), it is not suspended and it
 * still has `sso`. Read from MongoDB at every landing, never from the token
 * cache, so a change made by any API process applies at once.
 */
export async function motdServerAllowed(
	ticket: { serverId: unknown; serverKeyHash?: string | null },
	now = new Date()
): Promise<boolean> {
	if (!ticket.serverKeyHash) {
		return false;
	}
	const server = await GameServerModel.findOne({
		$or: [
			{ apiKeyHash: ticket.serverKeyHash },
			{
				previousApiKeyHash: ticket.serverKeyHash,
				previousKeyExpiresAt: { $gt: now },
			},
		],
		_id: ticket.serverId,
		enabled: true,
	})
		.select("address alias capabilities locked suspendedAt trust")
		.lean();
	if (!server) {
		return false;
	}
	const ctx = toServerCtx(server);
	return !ctx.suspended && hasCapability(ctx, "sso");
}

export async function mintMotdToken(
	server: GameServerCtx,
	steamId: string,
	redirect: string | undefined,
	serverKeyHash: string,
	now = new Date()
): Promise<{ expiresAt: Date; token: string }> {
	const where = { serverId: server._id, steamId };
	const presence = await GamePresenceModel.findOne({
		endedAt: null,
		lastSeenAt: {
			$gte: new Date(now.getTime() - MOTD_PRESENCE_FRESH_SECONDS * 1000),
		},
		serverId: server._id,
		steamId,
	})
		.select("userId")
		.lean();
	if (!presence?.userId) {
		logMotdRefusal("not_present", where);
		throw new GameRejection(
			"NOT_PRESENT",
			"No fresh session on this server",
			404
		);
	}
	const refusal = await checkMotdAccount(presence.userId, steamId);
	if (refusal) {
		logMotdRefusal(refusal, where);
		const [code, message, status] = ACCOUNT_REJECTIONS[refusal] ?? [
			"FORBIDDEN",
			"User cannot sign in",
			403,
		];
		throw new GameRejection(code, message, status);
	}
	const recent = await GameMotdTokenModel.exists({
		createdAt: {
			$gt: new Date(now.getTime() - MOTD_TOKEN_COOLDOWN_SECONDS * 1000),
		},
		steamId,
	});
	if (recent) {
		logMotdRefusal("rate_limited", where);
		throw new GameRejection("RATE_LIMITED", "A token was minted recently", 429);
	}
	const token = randomBytes(32).toString("base64url");
	const expiresAt = new Date(now.getTime() + MOTD_TOKEN_TTL_SECONDS * 1000);
	await GameMotdTokenModel.create({
		createdAt: now,
		expiresAt,
		redirect: safeRedirect(redirect),
		serverId: server._id,
		serverKeyHash,
		steamId,
		tokenHash: hashToken(token),
		userId: presence.userId,
	});
	return { expiresAt, token };
}

const TRAILING_SLASH_RE = /\/+$/;

/** Public web origin (`BETTER_AUTH_URL`; `/api/*` is proxied there). */
export const webOrigin = () =>
	ENV.BETTER_AUTH_URL.replace(TRAILING_SLASH_RE, "");

/**
 * `mintMotdToken` + the one-time landing URL handed to the plugin
 * (`POST /players/:id/motd-token`, `GET /players/:id/motd-link`).
 * Rejections carry their HTTP status (404 NOT_PRESENT/NO_ACCOUNT,
 * 403 FORBIDDEN/ROLE, 429 RATE_LIMITED); the plugin then opens
 * the public page signed out.
 */
export async function mintMotdLink(
	server: GameServerCtx,
	steamId: string,
	redirect: string | undefined,
	serverKeyHash: string
): Promise<{ expiresAt: number; url: string }> {
	const { expiresAt, token } = await mintMotdToken(
		server,
		steamId,
		redirect,
		serverKeyHash
	);
	return {
		expiresAt: Math.floor(expiresAt.getTime() / 1000),
		url: `${webOrigin()}/api/game/v1/public/motd/${token}`,
	};
}

const TOKEN_RE = /^[A-Za-z0-9_-]{20,100}$/;

/** Claim a token once (atomic). Null when unknown, used or expired. */
export function claimMotdToken(token: string, now = new Date()) {
	if (!TOKEN_RE.test(token)) {
		return Promise.resolve(null);
	}
	return GameMotdTokenModel.findOneAndUpdate(
		{ expiresAt: { $gt: now }, tokenHash: hashToken(token), usedAt: null },
		{ $set: { usedAt: now } },
		{ returnDocument: "after" }
	).lean();
}

/** Better Auth signed-cookie value `<value>.<base64 HMAC-SHA256>` (URI-encode when serialising). */
export function signCookieValue(value: string, secret: string): string {
	const signature = createHmac("sha256", secret).update(value).digest("base64");
	return `${value}.${signature}`;
}
