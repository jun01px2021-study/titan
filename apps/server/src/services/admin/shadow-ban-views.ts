// What staff see of shadow bans (#261): the ones on a player's page. Players
// never see one, not even their own.
import { hasRole, outranks, type Role } from "@hype/auth/lib/roles";
import { plainPlayerName } from "@hype/contracts/colour-codes";
import {
	SHADOW_BAN_LIMITS,
	type ShadowBansResponse,
	type ShadowBanView,
} from "@hype/contracts/shadow-bans";
import { type mongoose, ShadowBanModel } from "@hype/db";

import {
	loadPeople,
	type PersonSummary,
	personOrUnknown,
} from "../support/people";
import { getBanReviewSettings } from "./ban-review-settings";
import type { StaffActor } from "./logs";

type ObjectId = mongoose.Types.ObjectId;
type People = Map<string, PersonSummary>;

/** A `shadow_bans` row as the services read it. */
export interface ShadowBanLean {
	_id: ObjectId;
	createdAt: Date;
	expiresAt: Date;
	issuedById: ObjectId;
	liftedAt?: Date | null;
	liftedById?: ObjectId | null;
	liftReason?: string | null;
	reason: string;
	steamId: string;
	userId: ObjectId;
}

export type ShadowBanStaff = StaffActor & { role: Role };

/** Shadow bans shown on a player's page: far more than anyone gets. */
const PLAYER_LIMIT = 100;

export const shadowBanInForce = (
	ban: Pick<ShadowBanLean, "expiresAt" | "liftedAt">,
	now: Date
): boolean => !ban.liftedAt && ban.expiresAt.getTime() > now.getTime();

/**
 * The most days one staff member may give alone. A normal ban of
 * `reviewMinDays` or more goes to a staff vote, so a shadow ban, which has no
 * vote, stays below that.
 */
export async function shadowBanMaxDays(
	session?: mongoose.ClientSession
): Promise<number> {
	const { reviewMinDays } = await getBanReviewSettings(session);
	return Math.max(1, Math.min(reviewMinDays - 1, SHADOW_BAN_LIMITS.maxDays));
}

/**
 * Who may lift a shadow ban: whoever gave it, or an admin and up. Never the
 * player themselves, and only for a lower role.
 */
export const mayLiftShadowBan = (
	viewer: ShadowBanStaff,
	ban: Pick<ShadowBanLean, "issuedById" | "userId">,
	playerRole: string | null | undefined
): boolean =>
	String(ban.userId) !== String(viewer.id) &&
	(viewer.role === "root" || outranks(viewer.role, playerRole)) &&
	(String(ban.issuedById) === String(viewer.id) ||
		hasRole(viewer.role, "admin"));

const personOf = (people: People, id: ObjectId) => {
	const p = personOrUnknown(people, id);
	return {
		avatar: p.avatar || null,
		id: p.id,
		name: plainPlayerName(p.name) || "Unknown",
		steamId: p.steamId,
	};
};

function staffView(
	ban: ShadowBanLean,
	people: People,
	viewer: ShadowBanStaff,
	playerRole: string | undefined,
	now: Date
): ShadowBanView {
	const active = shadowBanInForce(ban, now);
	return {
		active,
		canDecide: active && mayLiftShadowBan(viewer, ban, playerRole),
		createdAt: ban.createdAt.toISOString(),
		expiresAt: ban.expiresAt.toISOString(),
		givenBy: personOf(people, ban.issuedById),
		id: String(ban._id),
		liftedAt: ban.liftedAt?.toISOString() ?? null,
		liftedBy: ban.liftedById ? personOf(people, ban.liftedById) : null,
		liftReason: ban.liftReason ?? null,
		reason: ban.reason,
	};
}

/** GET /api/admin/users/:id/shadow-bans */
export async function listPlayerShadowBans(
	viewer: ShadowBanStaff,
	target: { _id: unknown; role?: string; steamId?: string },
	now = new Date()
): Promise<ShadowBansResponse> {
	const [bans, maxDays] = await Promise.all([
		ShadowBanModel.find({ userId: String(target._id) })
			.sort({ createdAt: -1, _id: -1 })
			.limit(PLAYER_LIMIT)
			.lean<ShadowBanLean[]>(),
		shadowBanMaxDays(),
	]);
	const people = await loadPeople(
		bans.flatMap((ban) =>
			[ban.issuedById, ban.liftedById].flatMap((id) => (id ? [String(id)] : []))
		)
	);
	return {
		// Never for staff (./shadow-bans.ts), so also never for the viewer.
		canGive:
			!hasRole(target.role, "mod") &&
			Boolean(target.steamId) &&
			!bans.some((ban) => shadowBanInForce(ban, now)),
		items: bans.map((ban) => staffView(ban, people, viewer, target.role, now)),
		maxDays,
	};
}
