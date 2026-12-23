// What staff see of ban appeals (/admin/ban-appeals, #1629): the list, newest
// first in cursor pages with its filters, and one appeal with the ban it is
// about, the player's bans and other appeals, reports about them, the staff
// vote, staff notes and the conversation. The writes are in
// ./ban-appeal-admin.ts and ./ban-appeal-decide.ts.
import {
	type AdminBanAppealDetail,
	type AdminBanAppealRow,
	BAN_APPEAL_DATE_DAYS,
	type BanAppealDateFilter,
	type BanAppealEvidence,
	type BanAppealStatusFilter,
} from "@hype/contracts/admin-ban-appeals";
import { REPORTS_PATH } from "@hype/contracts/admin-reports";
import {
	isOpenBanAppeal,
	OPEN_BAN_APPEAL_STATUSES,
} from "@hype/contracts/ban-appeal";
import {
	BanAppealModel,
	BanReviewModel,
	type mongoose,
	PlayerReportModel,
	ProfileModel,
} from "@hype/db";
import { cursorFilter, encodeCursor } from "@hype/db/lib/pagination";
import { escapeRegex } from "@hype/db/lib/text";

import {
	allOf,
	LIST_SEARCH_MAX_TIME_MS,
	rowWordsFilter,
	searchWords,
	underSearchCap,
} from "../core/list-search";
import { peopleOfRows } from "../core/list-search-rows";
import {
	type AppealRow,
	appealConversation,
	appealMessages,
} from "../support/ban-appeal-store";
import { embedExcerpt } from "../support/discord";
import { loadPeople } from "../support/people";
import { type AppealViewer, appealPowers } from "./ban-appeal-powers";
import {
	type BanFields,
	banView,
	rowFields,
	rowView,
	scopeWords,
	staffRef,
	type VoteRow,
	voteView,
} from "./ban-appeal-views";
import { activeBanRows, findOpenReview, longestBan } from "./ban-review-cases";
import { banHistory } from "./bans";
import { AdminError } from "./errors";

type Id = string | mongoose.Types.ObjectId;
type ObjectId = mongoose.Types.ObjectId;

const DAY_MS = 86_400_000;
const EARLIER_MAX = 50;
const EVIDENCE_MAX = 20;
const EVIDENCE_TEXT = 300;
const PLAYER_REPORT_CATEGORY = "Player Report";

export interface BanAppealListQuery {
	cursor?: string;
	date: BanAppealDateFilter;
	limit: number;
	/** Name, SteamID or number. */
	q?: string;
	status: BanAppealStatusFilter;
}

/** Open appeals the player wrote on last: the staff queue count. */
export const WAITING_APPEALS = {
	lastMessageStaff: { $ne: true },
	status: { $in: [...OPEN_BAN_APPEAL_STATUSES] },
};

export const countWaitingAppeals = (): Promise<number> =>
	BanAppealModel.countDocuments(WAITING_APPEALS).exec();

function statusFilter(status: BanAppealStatusFilter): Record<string, unknown> {
	if (status === "all") {
		return {};
	}
	return status === "open"
		? { status: { $in: [...OPEN_BAN_APPEAL_STATUSES] } }
		: { status };
}

const dateFilter = (
	date: BanAppealDateFilter,
	now: Date
): Record<string, unknown> =>
	date === "all"
		? {}
		: {
				createdAt: {
					$gte: new Date(now.getTime() - BAN_APPEAL_DATE_DAYS[date] * DAY_MS),
				},
			};

/** GET /api/admin/ban-appeals: newest first, by the list's filters. */
export async function listBanAppeals(
	query: BanAppealListQuery,
	now = new Date()
): Promise<{ items: AdminBanAppealRow[]; nextCursor: string | null }> {
	const words = searchWords(query.q);
	const docs = await underSearchCap(words, async () => {
		const people = await peopleOfRows(
			words,
			BanAppealModel,
			"userId",
			{},
			"userId"
		);
		return await BanAppealModel.find(
			allOf(
				statusFilter(query.status),
				dateFilter(query.date, now),
				rowWordsFilter(words, {
					fields: ["playerName", "steamId"],
					numberField: "number",
					people,
					peopleFields: ["userId"],
				}),
				cursorFilter(query.cursor, "createdAt", -1)
			),
			{ message: 0, notes: 0 }
		)
			.sort({ createdAt: -1, _id: -1 })
			.limit(query.limit + 1)
			.maxTimeMS(LIST_SEARCH_MAX_TIME_MS)
			.lean<AppealRow[]>();
	});
	const page = docs.slice(0, query.limit);
	const bans = page.flatMap((d) => (d.ban ? [d.ban] : []));
	const [people, scopeOf] = await Promise.all([
		loadPeople([
			...page.map((d) => d.userId),
			...bans.flatMap((b) => (b.bannedById ? [b.bannedById] : [])),
		]),
		scopeWords(bans),
	]);
	const last = page.at(-1);
	return {
		items: page.map((d) => rowView(d, people, scopeOf)),
		nextCursor:
			docs.length > query.limit && last
				? encodeCursor(last.createdAt, last._id)
				: null,
	};
}

/* ------------------------------- one appeal ------------------------------- */

export async function loadAppeal(
	number: number,
	session?: mongoose.ClientSession
): Promise<AppealRow> {
	const appeal = await BanAppealModel.findOne({ number })
		.session(session ?? null)
		.lean<AppealRow>();
	if (!appeal) {
		throw new AdminError(
			404,
			"APPEAL_NOT_FOUND",
			"This ban appeal does not exist."
		);
	}
	return appeal;
}

/** Player reports that name the player or their SteamID. */
async function reportsAbout(appeal: AppealRow): Promise<BanAppealEvidence[]> {
	const profile = await ProfileModel.findOne(
		{ userId: appeal.userId },
		{ nickname: 1 }
	).lean<{ nickname?: string | null }>();
	const names = [profile?.nickname, appeal.playerName].flatMap((name) => {
		const clean = name?.trim().toLowerCase();
		return clean ? [clean] : [];
	});
	const or = [
		...(names.length > 0
			? [{ "ref.id": { $in: names }, "ref.type": "player" as const }]
			: []),
		...(appeal.steamId
			? [{ message: { $regex: escapeRegex(appeal.steamId) } }]
			: []),
	];
	if (or.length === 0) {
		return [];
	}
	const rows = await PlayerReportModel.find(
		{ $or: or, category: PLAYER_REPORT_CATEGORY },
		{ createdAt: 1, message: 1, number: 1, subject: 1 }
	)
		.sort({ number: -1 })
		.limit(EVIDENCE_MAX)
		.lean<
			{
				_id: ObjectId;
				createdAt: Date;
				message?: string;
				number: number;
				subject: string;
			}[]
		>();
	return rows.map((r) => ({
		createdAt: r.createdAt.toISOString(),
		href: `${REPORTS_PATH}/${r.number}`,
		id: String(r._id),
		text: embedExcerpt(r.message ?? "", EVIDENCE_TEXT),
		title: r.subject,
	}));
}

/** GET /api/admin/ban-appeals/:number */
export async function getBanAppeal(
	number: number,
	viewer: AppealViewer,
	now = new Date()
): Promise<AdminBanAppealDetail> {
	const appeal = await loadAppeal(number);
	const steamId = appeal.steamId ?? null;
	const [messages, history, active, vote, openVote, earlier, evidence] =
		await Promise.all([
			appealMessages(appeal._id),
			banHistory(steamId),
			steamId ? activeBanRows(steamId, now) : [],
			BanReviewModel.findOne(
				isOpenBanAppeal(appeal.status)
					? {
							$or: [
								{ ticketNumber: number },
								{ status: "open", userId: appeal.userId },
							],
						}
					: { ticketNumber: number }
			)
				.sort({ openedAt: -1 })
				.lean<VoteRow>(),
			findOpenReview(appeal.userId),
			BanAppealModel.find(
				{ _id: { $ne: appeal._id }, userId: appeal.userId },
				{ createdAt: 1, number: 1, status: 1 }
			)
				.sort({ createdAt: -1 })
				.limit(EARLIER_MAX)
				.lean<AppealRow[]>(),
			reportsAbout(appeal),
		]);
	const current = longestBan(active);
	const bans: BanFields[] = history.map((b) => ({
		...b,
		banId: b.id,
		issuedAt: b.createdAt,
	}));
	const shown = [
		...bans,
		...(appeal.ban ? [appeal.ban] : []),
		...(current ? [rowFields(current)] : []),
	];
	const [people, scopeOf] = await Promise.all([
		loadPeople(
			[
				appeal.userId,
				appeal.addedById,
				appeal.decidedById,
				...messages.map((m) => m.userId),
				...(appeal.notes ?? []).map((n) => n.authorId),
				...shown.map((b) => b.bannedById),
				...(vote?.votes ?? []).map((v) => v.voterId),
			].filter((id): id is Id => Boolean(id))
		),
		scopeWords(shown),
	]);
	return {
		...rowView(appeal, people, scopeOf),
		addedBy: staffRef(people, appeal.addedById),
		bans: bans.map((b) => banView(b, people, scopeOf(b))),
		can: appealPowers(
			{
				bans: active,
				open: isOpenBanAppeal(appeal.status),
				userId: appeal.userId,
				voteOpen: openVote !== null,
			},
			viewer
		),
		currentBan: current
			? banView(rowFields(current), people, scopeOf(rowFields(current)))
			: null,
		decidedAt: appeal.decidedAt?.toISOString() ?? null,
		decidedBy: staffRef(people, appeal.decidedById),
		decisionNote: appeal.decisionNote ?? null,
		earlier: earlier.map((a) => ({
			createdAt: a.createdAt.toISOString(),
			number: a.number,
			status: a.status,
		})),
		evidence,
		message: appeal.message,
		messages: appealConversation(appeal, messages, people),
		notes: (appeal.notes ?? []).map((n) => ({
			author: people.get(String(n.authorId))?.name ?? "Unknown",
			createdAt: n.createdAt.toISOString(),
			id: String(n._id),
			text: n.text,
		})),
		vote: vote ? voteView(vote, people) : null,
	};
}
