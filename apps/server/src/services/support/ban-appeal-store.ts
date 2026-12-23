// The records of ban appeals (BanAppeal and its messages, #1629) and what
// every writer shares: the player on the ban page (./ban-appeals.ts), staff in
// the console (../admin/ban-appeal-admin.ts) and the decision that closes one
// (./ban-appeal-decision.ts).
import {
	BAN_APPEAL_STATUS_TEXT,
	type BanAppealMessage as BanAppealMessageView,
	type BanAppealState,
} from "@hype/contracts/ban-appeal";
import {
	BanAppealMessageModel,
	BanAppealModel,
	nextSupportNumber,
	SupportTicketModel,
} from "@hype/db";

import {
	activeBanRows,
	longestBan,
	type ReviewTarget,
	reviewAppeal,
} from "../admin/ban-review-cases";
import { renderTicketMarkdown } from "./content";
import type { ClientSession, ObjectIdType } from "./mongo";
import { notifyUser } from "./notify";
import { type PersonSummary, personOrUnknown, SITE_AUTHOR } from "./people";

/** The player's page of appeal `number`; only its own player sees it there. */
export const appealHref = (number: number) => `/banned/${number}`;
export const adminAppealHref = (number: number) =>
	`/admin/ban-appeals/${number}`;

export const appealStatusLabel = (status: BanAppealState): string =>
	BAN_APPEAL_STATUS_TEXT[status];

/** The ban of an appeal, as it was when the appeal was sent. */
export interface AppealBanSnapshot {
	banId?: ObjectIdType | string | null;
	bannedById?: ObjectIdType | string | null;
	expiresAt?: Date | null;
	issuedAt?: Date | null;
	permanent?: boolean | null;
	reason?: string | null;
	servers?: string[] | null;
}

/** An appeal as the readers here use it (lean). */
export interface AppealRow {
	_id: ObjectIdType;
	addedById?: ObjectIdType | null;
	ban?: AppealBanSnapshot | null;
	createdAt: Date;
	decidedAt?: Date | null;
	decidedById?: ObjectIdType | null;
	decisionNote?: string | null;
	lastMessageAt: Date;
	lastMessageStaff?: boolean | null;
	message: string;
	notes?: {
		_id: ObjectIdType;
		authorId: ObjectIdType;
		createdAt: Date;
		text: string;
	}[];
	number: number;
	playerName?: string | null;
	status: BanAppealState;
	steamId?: string | null;
	userId: ObjectIdType;
}

export interface AppealMessageRow {
	_id: ObjectIdType;
	createdAt: Date;
	message: string;
	staff?: boolean | null;
	userId: ObjectIdType;
}

/** The replies on an appeal, oldest first. */
export async function appealMessages(
	appealId: ObjectIdType
): Promise<AppealMessageRow[]> {
	return await BanAppealMessageModel.find({ appealId })
		.sort({ createdAt: 1, _id: 1 })
		.lean<AppealMessageRow[]>();
}

/**
 * The conversation: the appeal itself, then its replies. `textOf` is what the
 * reader may see of a reply. The site's support sender only shows for a staff
 * message under the site author id; anyone else is looked up.
 */
export function appealConversation(
	appeal: AppealRow,
	replies: readonly AppealMessageRow[],
	people: Map<string, PersonSummary>,
	textOf: (reply: AppealMessageRow) => string = (r) => r.message
): BanAppealMessageView[] {
	return [
		{
			author: personOrUnknown(people, appeal.userId).name,
			createdAt: appeal.createdAt.toISOString(),
			html: renderTicketMarkdown(appeal.message),
			id: String(appeal._id),
			staff: false,
		},
		...replies.map((r) => ({
			author:
				r.staff === true && String(r.userId) === SITE_AUTHOR.id
					? SITE_AUTHOR.name
					: personOrUnknown(people, r.userId).name,
			createdAt: r.createdAt.toISOString(),
			html: renderTicketMarkdown(textOf(r)),
			id: String(r._id),
			staff: r.staff === true,
		})),
	];
}

/**
 * Insert an appeal with the player's ban as it is now, and put it to a staff
 * vote (or attach it to the one already running on the player), in the
 * caller's transaction. The caller checked that none is open.
 */
export async function createAppealRecord(
	input: {
		addedById?: ObjectIdType | string | null;
		message: string;
		target: ReviewTarget;
	},
	now: Date,
	session: ClientSession
): Promise<{ number: number }> {
	const { message, target } = input;
	const ban = target.steamId
		? longestBan(await activeBanRows(target.steamId, now, session))
		: undefined;
	// The ticket counter: an appeal never shares a number with a ticket, so an
	// old ticket link can find it.
	const number = await nextSupportNumber("ticket", SupportTicketModel);
	await BanAppealModel.create(
		[
			{
				addedById: input.addedById ?? null,
				ban: ban
					? {
							bannedById: ban.bannedById ?? null,
							banId: ban._id,
							expiresAt: ban.permanent ? null : (ban.expiresAt ?? null),
							issuedAt: ban.createdAt,
							permanent: ban.permanent,
							reason: ban.reason,
							servers: ban.servers ?? [],
						}
					: null,
				createdAt: now,
				lastMessageAt: now,
				message,
				number,
				playerName: target.label,
				status: "new",
				steamId: target.steamId,
				userId: target.id,
			},
		],
		{ session }
	);
	await reviewAppeal({ message, target, ticketNumber: number }, now, session);
	return { number };
}

/**
 * Insert a message on an appeal and date the appeal by it, in the caller's
 * transaction. `set`: the other fields that change with it (the status, the
 * decision).
 */
export async function writeAppealMessage(
	input: {
		appealId: ObjectIdType;
		author: { steamId?: string | null; userId: ObjectIdType | string };
		message: string;
		set?: Partial<Pick<AppealRow, "decidedAt" | "decisionNote" | "status">> & {
			decidedById?: ObjectIdType | string | null;
		};
		/** Posted by staff, or by the site itself. */
		staff: boolean;
	},
	now: Date,
	session: ClientSession
): Promise<{ id: string }> {
	const [row] = await BanAppealMessageModel.create(
		[
			{
				appealId: input.appealId,
				createdAt: now,
				message: input.message,
				staff: input.staff,
				steamId: input.author.steamId ?? undefined,
				userId: input.author.userId,
			},
		],
		{ session }
	);
	if (!row) {
		throw new Error("ban appeal message insert failed");
	}
	await BanAppealModel.updateOne(
		{ _id: input.appealId },
		{
			$inc: { replyCount: 1 },
			$set: {
				...input.set,
				lastMessageAt: now,
				lastMessageStaff: input.staff,
			},
		},
		{ session }
	);
	return { id: String(row._id) };
}

/** Staff started on it: a new appeal is under review from now on. */
export async function markAppealReviewing(
	number: number,
	session: ClientSession
): Promise<void> {
	await BanAppealModel.updateOne(
		{ number, status: "new" },
		{ $set: { status: "reviewing" } },
		{ session }
	);
}

/** Tell the player staff answered their appeal, or decided it. */
export async function notifyAppellant(
	appeal: { number: number; userId: ObjectIdType },
	kind: "decided" | "reply",
	session: ClientSession
): Promise<void> {
	await notifyUser(
		appeal.userId,
		{
			href: appealHref(appeal.number),
			ref: appeal.number,
			...(kind === "reply"
				? {
						message: `Staff answered your ban appeal #${appeal.number}.`,
						title: "Ban appeal reply",
						type: "ban-appeal.reply",
					}
				: {
						message: `Staff decided your ban appeal #${appeal.number}.`,
						title: "Ban appeal decided",
						type: "ban-appeal.decided",
					}),
		},
		session
	);
}
