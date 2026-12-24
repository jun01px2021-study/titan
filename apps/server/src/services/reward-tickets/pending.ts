// What a player sent in and staff have not decided on yet, with the tickets
// an approval would bring: open reports without a standing approval, and
// Workshop submissions still in review.
import type {
	RewardTicketPending,
	RewardTicketPendingItem,
	RewardTicketSettings,
} from "@hype/contracts/reward-tickets";
import {
	mongoose,
	RewardTicketGrantModel,
	TICKET_STATUS,
	WorkshopSubmissionModel,
} from "@hype/db";

import { CASE_STORES, type CaseStore } from "../support/cases";
import {
	isReportTicket,
	type ReportKindFields,
} from "../support/submissions/report-kind";

/** Rows on the page; the totals count all of them. */
const SHOWN = 5;
/** Most rows read of each kind. */
const READ = 200;

interface ReportRow extends ReportKindFields {
	createdAt: Date;
	number: number;
	status: number;
	subject: string;
}

async function openReports(
	{ records }: CaseStore,
	kind: "bug" | "report",
	userId: mongoose.Types.ObjectId,
	tickets: number
): Promise<RewardTicketPendingItem[]> {
	const rows = (
		await records
			.find(
				{ status: { $ne: TICKET_STATUS.closed }, userId },
				{ category: 1, createdAt: 1, number: 1, ref: 1, status: 1, subject: 1 }
			)
			.sort({ number: -1 })
			.limit(READ)
			.lean<ReportRow[]>()
	).filter(isReportTicket);
	if (rows.length === 0) {
		return [];
	}
	const approved = new Set(
		await RewardTicketGrantModel.distinct("sourceId", {
			active: true,
			source: "report",
			sourceId: { $in: rows.map((row) => String(row.number)) },
		})
	);
	return rows
		.filter((row) => !approved.has(String(row.number)))
		.map((row) => ({
			createdAt: row.createdAt.toISOString(),
			href: `/tickets/${row.number}`,
			id: String(row.number),
			kind,
			replied: row.status === TICKET_STATUS.supportReply,
			tickets,
			title: row.subject,
		}));
}

async function itemsInReview(
	userId: mongoose.Types.ObjectId,
	tickets: number
): Promise<RewardTicketPendingItem[]> {
	const rows = await WorkshopSubmissionModel.find(
		{ deleted: { $ne: true }, result: "pending", userId },
		{ createdAt: 1, title: 1 }
	)
		.sort({ createdAt: -1 })
		.limit(READ)
		.lean<{ _id: unknown; createdAt: Date; title: string }[]>();
	return rows.map((row) => ({
		createdAt: row.createdAt.toISOString(),
		href: `/workshop/${row._id}`,
		id: String(row._id),
		kind: "workshop" as const,
		replied: false,
		tickets,
		title: row.title,
	}));
}

/** Newest first. A kind that brings no tickets now is left out. */
export async function pendingTickets(
	userId: string,
	{ perReport, perWorkshop }: RewardTicketSettings
): Promise<RewardTicketPending> {
	const owner = new mongoose.Types.ObjectId(userId);
	const found = await Promise.all([
		perReport > 0
			? openReports(CASE_STORES.report, "report", owner, perReport)
			: [],
		perReport > 0 ? openReports(CASE_STORES.bug, "bug", owner, perReport) : [],
		perWorkshop > 0 ? itemsInReview(owner, perWorkshop) : [],
	]);
	const all = found
		.flat()
		.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
	return {
		items: all.slice(0, SHOWN),
		tickets: all.reduce((sum, item) => sum + item.tickets, 0),
		total: all.length,
	};
}
