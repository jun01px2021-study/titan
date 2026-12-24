// What people see of trade bans (#1695): the player their own, without staff
// names, and staff the ones on a player's page and in the list with the
// appeals to answer.
import { hasRole, outranks, type Role } from "@hype/auth/lib/roles";
import { plainPlayerName } from "@hype/contracts/colour-codes";
import {
	type OwnTradeBan,
	type OwnTradeBanResponse,
	TRADE_BAN_LIMITS,
	type TradeBanAppealStatus,
	type TradeBanList,
	type TradeBanListResponse,
	type TradeBansResponse,
	type TradeBanView,
} from "@hype/contracts/trade-bans";
import { type mongoose, TradeBanModel } from "@hype/db";
import { cursorFilter, cursorPage } from "@hype/db/lib/pagination";

import { activeTradeBanFilter } from "../core/trade-bans";
import {
	loadPeople,
	type PersonSummary,
	personOrUnknown,
} from "../support/people";
import type { StaffActor } from "./logs";

type ObjectId = mongoose.Types.ObjectId;

/** A `trade_bans` row as the services read it. */
export interface TradeBanLean {
	_id: ObjectId;
	appeal?: {
		answer?: string | null;
		decidedAt?: Date | null;
		decidedById?: ObjectId | null;
		message: string;
		sentAt: Date;
		status: TradeBanAppealStatus;
	} | null;
	createdAt: Date;
	expiresAt?: Date | null;
	issuedById: ObjectId;
	liftedAt?: Date | null;
	liftedById?: ObjectId | null;
	liftReason?: string | null;
	reason: string;
	steamId: string;
	userId: ObjectId;
}

export type TradeBanStaff = StaffActor & { role: Role };

/** Trade bans shown on a player's page: far more than anyone gets. */
const PLAYER_LIMIT = 100;

export const tradeBanInForce = (
	ban: Pick<TradeBanLean, "expiresAt" | "liftedAt">,
	now: Date
): boolean =>
	!ban.liftedAt && (!ban.expiresAt || ban.expiresAt.getTime() > now.getTime());

/**
 * Who may lift a trade ban and answer its appeal: whoever gave it, or an
 * admin and up. Never the player themselves, and only for a lower role.
 */
export const mayDecideTradeBan = (
	viewer: TradeBanStaff,
	ban: Pick<TradeBanLean, "issuedById" | "userId">,
	playerRole: string | null | undefined
): boolean =>
	String(ban.userId) !== String(viewer.id) &&
	(viewer.role === "root" || outranks(viewer.role, playerRole)) &&
	(String(ban.issuedById) === String(viewer.id) ||
		hasRole(viewer.role, "admin"));

const ownView = (ban: TradeBanLean): OwnTradeBan => ({
	appeal: ban.appeal
		? {
				answer: ban.appeal.answer ?? null,
				decidedAt: ban.appeal.decidedAt?.toISOString() ?? null,
				message: ban.appeal.message,
				sentAt: ban.appeal.sentAt.toISOString(),
				status: ban.appeal.status,
			}
		: null,
	createdAt: ban.createdAt.toISOString(),
	expiresAt: ban.expiresAt?.toISOString() ?? null,
	id: String(ban._id),
	reason: ban.reason,
});

type People = Map<string, PersonSummary>;

const personOf = (people: People, id: ObjectId) => {
	const p = personOrUnknown(people, id);
	return {
		avatar: p.avatar || null,
		id: p.id,
		name: plainPlayerName(p.name) || "Unknown",
		steamId: p.steamId,
	};
};

const personOrNull = (people: People, id: ObjectId | null | undefined) =>
	id ? personOf(people, id) : null;

const peopleOf = (bans: TradeBanLean[]): Promise<People> =>
	loadPeople(
		bans.flatMap((ban) =>
			[
				ban.userId,
				ban.issuedById,
				ban.liftedById,
				ban.appeal?.decidedById,
			].flatMap((id) => (id ? [String(id)] : []))
		)
	);

function staffView(
	ban: TradeBanLean,
	people: People,
	viewer: TradeBanStaff,
	now: Date
): TradeBanView {
	const own = ownView(ban);
	const active = tradeBanInForce(ban, now);
	return {
		...own,
		active,
		appeal: own.appeal
			? {
					...own.appeal,
					decidedBy: personOrNull(people, ban.appeal?.decidedById),
				}
			: null,
		canDecide:
			active &&
			mayDecideTradeBan(viewer, ban, personOrUnknown(people, ban.userId).role),
		givenBy: personOf(people, ban.issuedById),
		liftedAt: ban.liftedAt?.toISOString() ?? null,
		liftedBy: personOrNull(people, ban.liftedById),
		liftReason: ban.liftReason ?? null,
	};
}

/** GET /api/me/trade-ban */
export async function ownTradeBan(
	userId: string,
	now = new Date()
): Promise<OwnTradeBanResponse> {
	const ban = await TradeBanModel.findOne({
		...activeTradeBanFilter(now),
		userId,
	})
		.sort({ createdAt: -1 })
		.lean<TradeBanLean>();
	return ban
		? { ban: ownView(ban), canAppeal: !ban.appeal }
		: { ban: null, canAppeal: false };
}

/** GET /api/admin/users/:id/trade-bans */
export async function listPlayerTradeBans(
	viewer: TradeBanStaff,
	target: { _id: unknown; role?: string; steamId?: string },
	now = new Date()
): Promise<TradeBansResponse> {
	const userId = String(target._id);
	const bans = await TradeBanModel.find({ userId })
		.sort({ createdAt: -1, _id: -1 })
		.limit(PLAYER_LIMIT)
		.lean<TradeBanLean[]>();
	const people = await peopleOf(bans);
	return {
		canGive:
			userId !== String(viewer.id) &&
			(viewer.role === "root" || outranks(viewer.role, target.role)) &&
			Boolean(target.steamId) &&
			!bans.some((ban) => tradeBanInForce(ban, now)),
		items: bans.map((ban) => staffView(ban, people, viewer, now)),
	};
}

const listFilter = (list: TradeBanList, now: Date): Record<string, unknown> => {
	if (list === "ended") {
		return { $or: [{ liftedAt: { $ne: null } }, { expiresAt: { $lte: now } }] };
	}
	return list === "appeals"
		? { ...activeTradeBanFilter(now), "appeal.status": "open" }
		: activeTradeBanFilter(now);
};

/** GET /api/admin/trade-bans, newest first. */
export async function listTradeBans(
	viewer: TradeBanStaff,
	{ cursor, list }: { cursor?: string; list: TradeBanList },
	now = new Date()
): Promise<TradeBanListResponse> {
	const limit = TRADE_BAN_LIMITS.pageSize;
	// Both filters may be an $or: one each in an $and.
	const rows = await TradeBanModel.find({
		$and: [listFilter(list, now), cursorFilter(cursor, "createdAt", -1)],
	})
		.sort({ createdAt: -1, _id: -1 })
		.limit(limit + 1)
		.lean<TradeBanLean[]>();
	const page = cursorPage(rows, limit, (ban) => ({
		id: ban._id,
		v: ban.createdAt,
	}));
	const people = await peopleOf(page.items);
	return {
		items: page.items.map((ban) => ({
			...staffView(ban, people, viewer, now),
			player: personOf(people, ban.userId),
		})),
		nextCursor: page.nextCursor,
	};
}

/** Appeals of bans still in force: the staff queue count. */
export const countOpenTradeBanAppeals = (now = new Date()): Promise<number> =>
	TradeBanModel.countDocuments(listFilter("appeals", now));
