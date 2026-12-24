// When a staff application was decided (#1874), for its retention rule
// (./application-rule) and the holds (./holds).
//
// The application's own decision comes first: the status staff set in
// /admin/applications, dated by `decidedAt`, or a card designer's accept
// (`acceptedAt`). Whether its conversation is open or closed changes nothing
// then: new or reviewing is undecided, accepted or rejected is decided. Only
// an application with neither (from before staff could set a status) is read
// from its conversation (./application-threads): closed means decided, dated
// like any close (./ticket-parts).
import {
	APPLICATION_STATUSES,
	type ApplicationStatus,
	isDecidedApplicationStatus,
} from "@hype/contracts/admin-applications";
import { type mongoose, StaffApplicationModel, TICKET_STATUS } from "@hype/db";

import { matchingThreads } from "./application-threads";
import { DECIDED_APPLICATION_RETENTION_DAYS } from "./periods";
import { quietBefore } from "./ticket-parts";

type Id = mongoose.Types.ObjectId;

const DAY_MS = 86_400_000;

/**
 * Decisions carry their date from here on. One without a date was made
 * earlier, on a day nobody wrote down, so it counts as made now: late is
 * safe, early would delete too soon.
 */
export const DECISIONS_DATED_SINCE = new Date("2027-01-01T00:00:00Z");

/** What the rule reads of an application. */
export interface DecisionRow {
	_id: Id;
	acceptedAt?: unknown;
	decidedAt?: unknown;
	status?: unknown;
	ticketId?: unknown;
}

export const DECISION_PROJECTION = {
	acceptedAt: 1,
	decidedAt: 1,
	status: 1,
	ticketId: 1,
} as const;

/**
 * - `decided`: staff decided it before the cutoff.
 * - `kept`: undecided, or decided after the cutoff.
 * - `ticket`: nothing on the application says; its conversation does.
 */
export type Decision = "decided" | "kept" | "ticket";

const isStatus = (value: unknown): value is ApplicationStatus =>
	APPLICATION_STATUSES.includes(value as ApplicationStatus);

/** The application's own decision, as of `cutoff`. */
export function decisionBefore(row: DecisionRow, cutoff: Date): Decision {
	let at: Date;
	if (isStatus(row.status)) {
		if (!isDecidedApplicationStatus(row.status)) {
			return "kept";
		}
		at = row.decidedAt instanceof Date ? row.decidedAt : DECISIONS_DATED_SINCE;
	} else if (row.acceptedAt instanceof Date) {
		at = row.acceptedAt;
	} else {
		return "ticket";
	}
	return at < cutoff ? "decided" : "kept";
}

/**
 * Open conversations that hold nobody any more: their application was decided
 * over its whole period ago and nobody wrote there since. Such a conversation
 * is never closed on its own (./idle-ticket-rule leaves those of applications
 * alone), so its hold would keep the application for good. The ids count for
 * application threads and for the tickets they were.
 */
export async function settledApplicationTicketIds(now: Date): Promise<Id[]> {
	const cutoff = new Date(
		now.getTime() - DECIDED_APPLICATION_RETENTION_DAYS * DAY_MS
	);
	const rows = (await StaffApplicationModel.collection
		.find(
			{
				$or: [{ status: { $type: "string" } }, { acceptedAt: { $lt: cutoff } }],
			},
			{ projection: DECISION_PROJECTION }
		)
		.toArray()) as DecisionRow[];
	const decided = rows
		.filter((row) => decisionBefore(row, cutoff) === "decided")
		.map((row) => row.ticketId as Id);
	if (decided.length === 0) {
		return [];
	}
	const quiet = await matchingThreads(decided, {
		$and: [quietBefore(cutoff), { status: { $ne: TICKET_STATUS.closed } }],
	});
	return quiet.flatMap(({ rows: threads }) => threads.map((t) => t._id));
}
