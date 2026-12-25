// Shadow bans (#261): the one place that writes them. The player keeps
// playing on the official game servers, deals no damage to other players and
// takes more from them (the titan-admin plugin, from the `shadowBan` section
// of ../game/server-admin/shadow-ban.ts).
//
// Nothing here tells the player: no notification, email, Discord post or
// sign-out. The staff log and the player's staff page are the only record
// anyone reads.
//
// One at a time: the player's user row is locked first, so two staff members
// at the same moment do not both give one.
import { hasRole } from "@hype/auth/lib/roles";
import type { ShadowBanInput } from "@hype/contracts/shadow-bans";
import { ShadowBanModel, UserModel } from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";

import { logEvent } from "../../lib/request-log";
import { activeShadowBanFilter } from "../core/shadow-bans";
import { bumpRevs, revFromDate } from "../game/core/revs";
import { assertBanWithinScope } from "./ban-scope";
import { AdminError } from "./errors";
import { logStaffAction } from "./logs";
import {
	mayLiftShadowBan,
	type ShadowBanLean,
	type ShadowBanStaff,
	shadowBanInForce,
	shadowBanMaxDays,
} from "./shadow-ban-views";

export interface ShadowBanTarget {
	id: string;
	name: string;
	role?: string;
	steamId: string;
}

const DAY_MS = 86_400_000;

const daysText = (days: number) => (days === 1 ? "1 day" : `${days} days`);

const label = (steamId: string, name: string) => `"${steamId}" (${name})`;

/**
 * Tell the game servers to read the player's section again. The change stream
 * watch (../game/server-admin/sections.ts) does the same, so a failure here
 * only costs time.
 */
const resync = (steamId: string, now: Date) =>
	bumpRevs(steamId, ["shadowBan"], revFromDate(now)).catch((error: unknown) => {
		logEvent("warn", { action: "admin.shadow_ban.rev_bump_failed" }, error);
	});

/** POST /api/admin/users/:id/shadow-bans. The caller checked the roles. */
export async function giveShadowBan(
	actor: ShadowBanStaff,
	target: ShadowBanTarget,
	input: ShadowBanInput,
	now = new Date()
): Promise<{ id: string }> {
	if (hasRole(target.role, "mod")) {
		throw new AdminError(
			409,
			"TARGET_IS_STAFF",
			"Staff can see shadow bans. Take the staff role away first."
		);
	}
	// It counts on every official server, like a normal ban for all servers.
	await assertBanWithinScope(actor, null);
	const id = await withTransaction(async (session) => {
		const maxDays = await shadowBanMaxDays(session);
		if (input.days > maxDays) {
			throw new AdminError(
				400,
				"SHADOW_BAN_TOO_LONG",
				`A shadow ban lasts ${daysText(maxDays)} at most. Give a normal ban for longer.`
			);
		}
		await UserModel.updateOne(
			{ _id: target.id },
			{ $set: { updatedAt: new Date() } },
			{ session }
		);
		const standing = await ShadowBanModel.exists({
			...activeShadowBanFilter(now),
			userId: target.id,
		}).session(session);
		if (standing) {
			throw new AdminError(
				409,
				"ALREADY_SHADOW_BANNED",
				"This player already has a shadow ban. Lift it first to give another."
			);
		}
		const [doc] = await ShadowBanModel.create(
			[
				{
					createdAt: now,
					expiresAt: new Date(now.getTime() + input.days * DAY_MS),
					issuedById: actor.id,
					reason: input.reason,
					steamId: target.steamId,
					userId: target.id,
				},
			],
			{ session }
		);
		if (!doc) {
			throw new Error("shadow ban insert failed");
		}
		const banId = String(doc._id);
		await logStaffAction(
			actor,
			`gave ${label(target.steamId, target.name)} a shadow ban, ${daysText(input.days)} (${input.reason})`,
			{
				on: {
					target: `shadow-ban:${banId}`,
					undo: { id: banId, kind: "shadow-ban" },
				},
				session,
			}
		);
		return banId;
	});
	await resync(target.steamId, now);
	return { id };
}

/** POST /api/admin/shadow-bans/:id/lift */
export async function liftShadowBan(
	actor: ShadowBanStaff,
	banId: string,
	reason: string,
	now = new Date()
): Promise<void> {
	const steamId = await withTransaction(async (session) => {
		const ban = await ShadowBanModel.findById(banId)
			.session(session)
			.lean<ShadowBanLean>();
		if (!ban) {
			throw new AdminError(
				404,
				"SHADOW_BAN_NOT_FOUND",
				"Shadow ban not found."
			);
		}
		const player = await UserModel.findById(ban.userId, { name: 1, role: 1 })
			.session(session)
			.lean<{ name?: string; role?: string | null }>();
		if (!mayLiftShadowBan(actor, ban, player?.role)) {
			throw new AdminError(
				403,
				"FORBIDDEN",
				"Only the staff member who gave this shadow ban or an admin can lift it."
			);
		}
		if (!shadowBanInForce(ban, now)) {
			throw new AdminError(
				409,
				"SHADOW_BAN_ENDED",
				"This shadow ban has already ended."
			);
		}
		const res = await ShadowBanModel.updateOne(
			{ _id: ban._id, liftedAt: null },
			{ $set: { liftedAt: now, liftedById: actor.id, liftReason: reason } },
			{ session }
		);
		if (res.matchedCount === 0) {
			throw new AdminError(
				409,
				"SHADOW_BAN_CHANGED",
				"This shadow ban just changed. Look at it again."
			);
		}
		await logStaffAction(
			actor,
			`lifted the shadow ban of ${label(ban.steamId, player?.name ?? "Unknown")} (${reason})`,
			{ on: { target: `shadow-ban:${banId}` }, session }
		);
		return ban.steamId;
	});
	await resync(steamId, now);
}
