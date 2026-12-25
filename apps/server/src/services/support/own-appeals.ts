// A player's ban appeals as rows of their "My requests" list (#1629). Appeals
// have a shape of their own (./ban-appeal-store.ts), so they become rows here;
// one opens on its own page (/banned/<number>), not as a ticket.
import {
	BAN_APPEAL_STATUS_TEXT,
	type BanAppealState,
	isOpenBanAppeal,
} from "@hype/contracts/ban-appeal";
import {
	BanAppealMessageModel,
	BanAppealModel,
	TICKET_STATUS,
	type TicketStatus,
} from "@hype/db";

import { hasAllWords } from "../core/list-search";
import { ObjectId, type ObjectIdType } from "./mongo";

const APPEAL_NAME = "Ban appeal";

interface AppealDoc {
	_id: ObjectIdType;
	createdAt: Date;
	lastMessageStaff?: boolean | null;
	number: number;
	status: BanAppealState;
}

/** The ticket status an appeal sorts and filters as. */
function ticketStatusOf(appeal: AppealDoc): TicketStatus {
	if (!isOpenBanAppeal(appeal.status)) {
		return TICKET_STATUS.closed;
	}
	return appeal.lastMessageStaff
		? TICKET_STATUS.supportReply
		: TICKET_STATUS.open;
}

/** Replies and the time of the last one, by appeal id. */
async function repliesOf(appeals: AppealDoc[]) {
	const rows = await BanAppealMessageModel.aggregate<{
		_id: ObjectIdType;
		last: Date;
		n: number;
	}>([
		{ $match: { appealId: { $in: appeals.map((a) => a._id) } } },
		{
			$group: {
				_id: "$appealId",
				last: { $max: "$createdAt" },
				n: { $sum: 1 },
			},
		},
	]);
	return new Map(rows.map((r) => [String(r._id), r]));
}

/** The appeals this player sent, as list rows. Few by nature, so all at once. */
export async function ownAppealRows(
	userId: string,
	filter: { status?: "open" | "closed" | undefined; words: readonly string[] }
) {
	const appeals = await BanAppealModel.find(
		{ userId: new ObjectId(userId) },
		{ createdAt: 1, lastMessageStaff: 1, number: 1, status: 1 }
	).lean<AppealDoc[]>();
	const found = appeals.filter(
		(a) =>
			(!filter.status ||
				isOpenBanAppeal(a.status) === (filter.status === "open")) &&
			hasAllWords(`${APPEAL_NAME} #${a.number}`, filter.words)
	);
	const replies = await repliesOf(found);
	return found.map((a) => ({
		category: APPEAL_NAME,
		createdAt: a.createdAt,
		id: String(a._id),
		kind: "appeal" as const,
		lastReplyAt: replies.get(String(a._id))?.last ?? null,
		number: a.number,
		replyCount: replies.get(String(a._id))?.n ?? 0,
		source: "site" as const,
		status: ticketStatusOf(a),
		statusLabel: BAN_APPEAL_STATUS_TEXT[a.status],
		subject: APPEAL_NAME,
	}));
}
