// Decided ban appeals, 2 years after the decision, with their messages: the
// period the privacy page gives "support tickets, reports and appeals, with
// their replies".
//
// Decided: accepted, shortened or denied, and `decidedAt`, the last message
// and the `_id` are all older than the cutoff. An appeal without a
// `decidedAt` (one copied from an old ticket) goes by its last write
// (`updatedAt`). Reopening an appeal gives it an open status again.
//
// Never deleted, whatever their age: open appeals, appeals of held players
// (./holds: an active ban or anything still open), appeals about a ban that is
// still active, appeals that name a held player by SteamID, and appeals whose
// staff vote is open.
//
// The staff vote on an appeal (`ban_reviews`) is part of the ban history and
// stays, but it holds a copy of the appeal's text. That copy and the appeal's
// number go with the appeal, like when staff delete one
// (../admin/ban-appeal-admin.ts deleteBanAppeal).
import {
	BAN_APPEAL_STATUSES,
	isOpenBanAppeal,
} from "@hype/contracts/ban-appeal";
import {
	BanAppealMessageModel,
	BanAppealModel,
	BanModel,
	BanReviewModel,
	mongoose,
	UserModel,
} from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";

import { notHeldPlayer } from "./hold-filters";
import { CLOSED_TICKET_RETENTION_DAYS } from "./periods";
import type {
	Filter,
	RemoveResult,
	RetentionRule,
	Row,
	RuleContext,
} from "./rule";
import { steamIdsIn } from "./steam-mentions";
import { idBefore } from "./ticket-parts";

type Id = mongoose.Types.ObjectId;
type Session = mongoose.mongo.ClientSession;

interface AppealRow {
	_id: Id;
	ban?: { banId?: unknown } | null;
	message?: string;
	number: number;
	steamId?: unknown;
	userId?: unknown;
}

const APPEAL_PROJECTION = {
	"ban.banId": 1,
	message: 1,
	number: 1,
	steamId: 1,
	userId: 1,
} as const;

/** Accepted, shortened, denied. A row with any other status, or none, stays. */
const DECIDED_STATUSES = BAN_APPEAL_STATUSES.filter(
	(status) => !isOpenBanAppeal(status)
);

const appeals = BanAppealModel.collection;
const bans = BanModel.collection;
const messages = BanAppealMessageModel.collection;
const reviews = BanReviewModel.collection;
const users = UserModel.collection;

const isId = (value: unknown): value is Id =>
	value instanceof mongoose.mongo.ObjectId;

const isText = (value: unknown): value is string => typeof value === "string";

/** Appeals decided, and last written to, before `cutoff`. */
const decidedBefore = (cutoff: Date): Filter => ({
	$or: [
		{ decidedAt: { $lt: cutoff } },
		{ decidedAt: null, updatedAt: { $not: { $gte: cutoff } } },
	],
	_id: { $lt: idBefore(cutoff) },
	lastMessageAt: { $not: { $gte: cutoff } },
	status: { $in: DECIDED_STATUSES },
});

/**
 * Ids of the appeals in `rows` whose ban is active: the ban the appeal was
 * about, or any other ban of the player, whatever server it covers. Like the
 * holds (./holds) it reads the `bans` rows and the copy on the account.
 */
async function appealsWithActiveBan(
	rows: readonly AppealRow[],
	now: Date,
	session?: Session
): Promise<Set<string>> {
	const options = session ? { session } : {};
	const banIds = rows.map((row) => row.ban?.banId).filter(isId);
	const steamIds = rows.map((row) => row.steamId).filter(isText);
	const userIds = rows.map((row) => row.userId).filter(isId);
	// One read after the other: reads of one transaction may not run in parallel.
	const active = await bans
		.find(
			{
				$and: [
					{ $or: [{ permanent: true }, { expiresAt: { $gt: now } }] },
					{
						$or: [
							{ _id: { $in: banIds } },
							{ steamId: { $in: steamIds } },
							{ userId: { $in: userIds } },
						],
					},
				],
				revokedAt: { $exists: false },
			},
			{ projection: { steamId: 1, userId: 1 }, ...options }
		)
		.toArray();
	const mirrored = await users
		.find(
			{
				$or: [{ banExpires: null }, { banExpires: { $gt: now } }],
				_id: { $in: userIds },
				banned: true,
			},
			{ projection: { _id: 1 }, ...options }
		)
		.toArray();
	const banned = new Set(
		[
			...active.flatMap((ban) => [ban._id, ban.steamId, ban.userId]),
			...mirrored.map((user) => user._id),
		]
			.filter((key) => key !== null && key !== undefined)
			.map(String)
	);
	return new Set(
		rows
			.filter((row) =>
				[row.ban?.banId, row.steamId, row.userId].some((key) =>
					banned.has(String(key))
				)
			)
			.map((row) => String(row._id))
	);
}

/** Numbers of the appeals in `rows` with a staff vote still open. */
async function numbersUnderVote(
	rows: readonly AppealRow[],
	session?: Session
): Promise<Set<unknown>> {
	const open = await reviews
		.find(
			{ status: "open", ticketNumber: { $in: rows.map((row) => row.number) } },
			{ projection: { ticketNumber: 1 }, ...(session ? { session } : {}) }
		)
		.toArray();
	return new Set(open.map((review) => review.ticketNumber));
}

/** Ids of the appeals that name a held player, in their text or a message. */
async function appealsNamingHeld(
	rows: readonly AppealRow[],
	{ holds }: RuleContext
): Promise<Set<string>> {
	const replies = await messages
		.find(
			{ appealId: { $in: rows.map((row) => row._id) } },
			{ projection: { appealId: 1, message: 1 } }
		)
		.toArray();
	const texts = [
		...rows.map((row) => ({ id: row._id, text: row.message })),
		...replies.map((reply) => ({ id: reply.appealId, text: reply.message })),
	];
	return new Set(
		texts
			.filter(({ text }) =>
				steamIdsIn(String(text ?? "")).some((id) => holds.steamIds.has(id))
			)
			.map(({ id }) => String(id))
	);
}

/** Ids of the appeals in a batch that have to stay. */
async function keepAppeals(rows: Row[], ctx: RuleContext) {
	const batch = rows as unknown as AppealRow[];
	const [banned, naming, underVote] = await Promise.all([
		appealsWithActiveBan(batch, ctx.now),
		appealsNamingHeld(batch, ctx),
		numbersUnderVote(batch),
	]);
	const voting = batch
		.filter((row) => underVote.has(row.number))
		.map((row) => String(row._id));
	return new Set([...banned, ...naming, ...voting]);
}

/**
 * One transaction: re-read which of `ids` are still decided before the cutoff,
 * without an active ban and without an open vote (staff may reopen one, or ban
 * the player again, while the sweep runs), then take the appeal out of its
 * staff vote and delete the messages and the appeals.
 */
function removeAppeals(
	ids: Id[],
	filter: Filter,
	ctx: RuleContext
): Promise<RemoveResult> {
	return withTransaction(async (session): Promise<RemoveResult> => {
		const rows = (await appeals
			.find(
				{ $and: [{ _id: { $in: ids } }, filter] },
				{ projection: APPEAL_PROJECTION, session }
			)
			.toArray()) as unknown as AppealRow[];
		const banned = await appealsWithActiveBan(rows, ctx.now, session);
		const underVote = await numbersUnderVote(rows, session);
		const doomed = rows.filter(
			(row) => !(banned.has(String(row._id)) || underVote.has(row.number))
		);
		if (doomed.length === 0) {
			return { deleted: 0, dependents: {} };
		}
		const appealIds = doomed.map((row) => row._id);
		const numbers = doomed.map((row) => row.number);
		await reviews.updateMany(
			{ kind: "appeal", ticketNumber: { $in: numbers } },
			{ $set: { requestReason: null } },
			{ session }
		);
		await reviews.updateMany(
			{ ticketNumber: { $in: numbers } },
			{ $set: { ticketNumber: null } },
			{ session }
		);
		const replies = await messages.deleteMany(
			{ appealId: { $in: appealIds } },
			{ session }
		);
		const deleted = await appeals.deleteMany(
			{ _id: { $in: appealIds } },
			{ session }
		);
		return {
			deleted: deleted.deletedCount,
			dependents: { ban_appeal_messages: replies.deletedCount },
		};
	});
}

export const decidedAppealRule: RetentionRule = {
	ageField: "_id",
	countDependents: async (ids) => ({
		ban_appeal_messages: await messages.countDocuments({
			appealId: { $in: ids },
		}),
	}),
	days: CLOSED_TICKET_RETENTION_DAYS,
	dependents: ["ban_appeal_messages"],
	expired: decidedBefore,
	keep: keepAppeals,
	model: BanAppealModel,
	notHeld: ({ holds }) =>
		notHeldPlayer(holds, { steamId: "steamId", users: ["userId"] }),
	projection: APPEAL_PROJECTION,
	remove: removeAppeals,
	writes: ["ban_reviews"],
};
