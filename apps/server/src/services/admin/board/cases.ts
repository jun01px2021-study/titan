// Support records on the staff board (#497): tickets, bug reports and player
// reports. A report about a forum thread or reply is a Forum card, a record
// opened in Discord a Discord card, the rest are Support cards; each record is
// on the board once. The reporter is never named, and a title loses the
// addresses and ids its writer put in it.
import { REPORTS_PATH } from "@hype/contracts/admin-reports";
import {
	BUG_REPORTS_PATH,
	BUG_SEVERITY_LABELS,
	type BugSeverity,
} from "@hype/contracts/bug-reports";
import type { BoardSource } from "@hype/contracts/staff-board";
import {
	TICKET_PRIORITY_LABELS,
	type TicketPriority,
} from "@hype/contracts/support-bulk";
import { ForumCommentModel, ForumThreadModel, TICKET_STATUS } from "@hype/db";

import {
	CASE_STORES,
	type CaseKind,
	MOVED_CATEGORIES,
} from "../../support/cases";
import { SECTION_CATEGORIES } from "../../support/categories";
import { scrubPersonalData } from "../../support/github-issue-text";
import { isValidObjectId, type ObjectIdType } from "../../support/mongo";
import { loadPeople } from "../../support/people";
import { adminTicketHref } from "../../support/ticket-replies";
import {
	type BoardItem,
	type BoardPart,
	doneSince,
	MAX_DONE,
	MAX_OPEN,
} from "./item";
import { type CaseMoveKind, caseColumn, caseMoves, isUrgent } from "./state";

const FIELDS = {
	assigneeId: 1,
	"bug.severity": 1,
	category: 1,
	createdAt: 1,
	"github.issue": 1,
	"github.url": 1,
	number: 1,
	priority: 1,
	ref: 1,
	source: 1,
	status: 1,
	subject: 1,
	tags: 1,
	updatedAt: 1,
} as const;

interface CaseRow {
	assigneeId?: ObjectIdType | null;
	bug?: { severity?: BugSeverity | null } | null;
	category: string;
	createdAt: Date;
	github?: { issue?: number | null; url?: string | null } | null;
	number: number;
	priority?: TicketPriority | null;
	ref?: { id?: string | null; type?: string | null } | null;
	source?: string | null;
	status: number;
	subject: string;
	tags?: string[] | null;
	updatedAt?: Date | null;
}

/** Applications and sponsorship requests have a staff section of their own. */
const KINDS: readonly CaseMoveKind[] = ["bug", "report", "ticket"];

/** The old ticket copies of records with a section of their own are not here. */
const OWN_CATEGORIES: Record<CaseMoveKind, { category?: { $nin: string[] } }> =
	{
		bug: {},
		report: {},
		ticket: {
			category: { $nin: [...SECTION_CATEGORIES, ...MOVED_CATEGORIES] },
		},
	};

/** Which cards may be missing when there are too many of one kind. */
const CUT: Record<CaseMoveKind, BoardSource[]> = {
	bug: ["ticket", "discord"],
	report: ["forum", "ticket", "discord"],
	ticket: ["ticket", "discord"],
};

/**
 * The staff page of a record. An application's or sponsorship request's page
 * goes by another id: its ticket link forwards there.
 */
export const caseHref = (kind: CaseKind, number: number): string => {
	if (kind === "bug") {
		return `${BUG_REPORTS_PATH}/${number}`;
	}
	return kind === "report"
		? `${REPORTS_PATH}/${number}`
		: adminTicketHref(number);
};

async function readKind(kind: CaseMoveKind) {
	const { records } = CASE_STORES[kind];
	const own = OWN_CATEGORIES[kind];
	const [open, done] = await Promise.all([
		records
			.find(
				{
					...own,
					status: {
						$in: [
							TICKET_STATUS.open,
							TICKET_STATUS.supportReply,
							TICKET_STATUS.userReply,
						],
					},
				},
				FIELDS
			)
			.sort({ number: -1 })
			.limit(MAX_OPEN + 1)
			.lean<CaseRow[]>(),
		records
			.find(
				{
					...own,
					status: TICKET_STATUS.closed,
					updatedAt: { $gte: doneSince() },
				},
				FIELDS
			)
			.sort({ updatedAt: -1 })
			.limit(MAX_DONE)
			.lean<CaseRow[]>(),
	]);
	return {
		cut: open.length > MAX_OPEN,
		kind,
		rows: [...open.slice(0, MAX_OPEN), ...done],
	};
}

const isForum = (row: CaseRow): boolean =>
	row.ref?.type === "forum_thread" || row.ref?.type === "forum_comment";

/** The titles of the reported threads, by the reported thread's or reply's id. */
async function threadTitles(rows: CaseRow[]): Promise<Map<string, string>> {
	const idsOf = (type: string) =>
		rows.flatMap(({ ref }) =>
			ref?.type === type && ref.id && isValidObjectId(ref.id) ? [ref.id] : []
		);
	const comments = await ForumCommentModel.find(
		{ _id: { $in: idsOf("forum_comment") } },
		{ threadId: 1 }
	).lean<{ _id: ObjectIdType; threadId: ObjectIdType }[]>();
	const threads = await ForumThreadModel.find(
		{
			_id: {
				$in: [...idsOf("forum_thread"), ...comments.map((c) => c.threadId)],
			},
		},
		{ title: 1 }
	).lean<{ _id: ObjectIdType; title: string }[]>();
	const titles = new Map(threads.map((t) => [String(t._id), t.title]));
	for (const comment of comments) {
		const title = titles.get(String(comment.threadId));
		if (title) {
			titles.set(String(comment._id), title);
		}
	}
	return titles;
}

function sourceOf(row: CaseRow): BoardSource {
	if (isForum(row)) {
		return "forum";
	}
	return row.source === "discord" ? "discord" : "ticket";
}

const LABELS: Record<CaseMoveKind, string> = {
	bug: "Bug report",
	report: "Report",
	ticket: "Ticket",
};

/** Bug reports have a severity, the others a priority; "normal" says nothing. */
function priorityOf(row: CaseRow): string | null {
	if (row.bug?.severity) {
		return BUG_SEVERITY_LABELS[row.bug.severity];
	}
	return row.priority && row.priority !== "normal"
		? TICKET_PRIORITY_LABELS[row.priority]
		: null;
}

function detailOf(row: CaseRow, titles: Map<string, string>): string {
	const title = isForum(row) && row.ref?.id ? titles.get(row.ref.id) : null;
	if (!title) {
		return row.category;
	}
	return row.ref?.type === "forum_comment"
		? `Reply in “${title}”`
		: `Thread “${title}”`;
}

/** Every support record on the board. */
export async function readCases(): Promise<BoardPart> {
	const kinds = await Promise.all(KINDS.map(readKind));
	const all = kinds.flatMap(({ rows }) => rows);
	const [people, titles] = await Promise.all([
		loadPeople(all.flatMap((r) => (r.assigneeId ? [r.assigneeId] : []))),
		threadTitles(all.filter(isForum)),
	]);
	const cardOf = (kind: CaseMoveKind, row: CaseRow): BoardItem => {
		const state = { assigned: Boolean(row.assigneeId), status: row.status };
		const assignee = row.assigneeId
			? people.get(String(row.assigneeId))
			: undefined;
		const issue = row.github?.issue;
		return {
			assignees: assignee ? [assignee.name] : [],
			column: caseColumn(state),
			detail: scrubPersonalData(detailOf(row, titles)),
			href: caseHref(kind, row.number),
			issue:
				issue && row.github?.url
					? { number: issue, url: row.github.url }
					: null,
			key: `${kind}:${row.number}`,
			kind,
			label: `${LABELS[kind]} #${row.number}`,
			labels: row.tags ?? [],
			moves: caseMoves(kind, state),
			number: row.number,
			priority: priorityOf(row),
			source: sourceOf(row),
			title: scrubPersonalData(row.subject),
			updatedAt: (row.updatedAt ?? row.createdAt).toISOString(),
			urgent: isUrgent(row.priority) || isUrgent(row.bug?.severity),
			where: null,
		};
	};
	return {
		cut: [...new Set(kinds.flatMap(({ cut, kind }) => (cut ? CUT[kind] : [])))],
		items: kinds.flatMap(({ kind, rows }) =>
			rows.map((row) => cardOf(kind, row))
		),
	};
}
