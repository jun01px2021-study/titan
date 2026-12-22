// The staff queue of player contracts (/admin/progression/player-contracts):
// Pending (oldest first, the 72 hour clock runs), Live, Reported (open
// player reports, from POST /api/support/reports type "contract") and Ended.
import {
	PLAYER_CONTRACT_QUEUES,
	type PlayerContractQueue,
	type PlayerContractQueuePage,
} from "@hype/contracts/player-contracts";
import type { BountyQueueSort } from "@hype/contracts/staff-list-options";
import {
	PlayerContractModel,
	SupportTicketModel,
	TICKET_STATUS,
} from "@hype/db";

import { searchWords } from "../core/list-search";
import { findRowsPage } from "../core/list-search-rows";
import { type PlayerContractDoc, toLedger, toSummaries } from "./dto";

const PAGE = 25;
const OBJECT_ID = /^[a-f\d]{24}$/i;
const ENDED = ["ended", "cancelled", "rejected", "taken_down"] as const;

/** Open report tickets per player contract id. */
async function openReports(): Promise<Map<string, number>> {
	const rows = await SupportTicketModel.aggregate<{ _id: string; n: number }>([
		{
			$match: {
				"ref.type": "contract",
				status: { $ne: TICKET_STATUS.closed },
			},
		},
		{ $group: { _id: "$ref.id", n: { $sum: 1 } } },
	]);
	return new Map(rows.map((r) => [String(r._id), r.n]));
}

function filterOf(tab: PlayerContractQueue, reported: string[]) {
	switch (tab) {
		case "pending":
			return { status: "pending" as const };
		case "live":
			return { status: "live" as const };
		case "reported":
			return { _id: { $in: reported } };
		default:
			return { status: { $in: [...ENDED] } };
	}
}

const SORT = {
	ended: { closedAt: -1, _id: -1 },
	live: { publishedAt: -1, _id: -1 },
	pending: { createdAt: 1, _id: 1 },
	reported: { createdAt: -1, _id: -1 },
} as const;

const ASKED_SORT: Record<
	Exclude<BountyQueueSort, "queue">,
	Record<string, 1 | -1>
> = {
	newest: { createdAt: -1, _id: -1 },
	oldest: { createdAt: 1, _id: 1 },
	reward: { rewardCents: -1, _id: -1 },
};

/** What the search reads: the contract's name and text, and its author. */
const SEARCH_FIELDS = ["name", "description", "authorName", "authorSteamId"];

interface PlayerContractQueueQuery {
	page: number;
	q: string;
	sort: BountyQueueSort;
	tab: PlayerContractQueue;
}

/** One page of a tab. The tabs' counts ignore the search. */
export async function playerContractQueue(
	{ page, q, sort, tab }: PlayerContractQueueQuery,
	now = new Date()
): Promise<PlayerContractQueuePage> {
	const reports = await openReports();
	const reported = [...reports.keys()].filter((id) => OBJECT_ID.test(id));
	const counts = Object.fromEntries(
		await Promise.all(
			PLAYER_CONTRACT_QUEUES.map(
				async (t) =>
					[
						t,
						await PlayerContractModel.countDocuments(filterOf(t, reported)),
					] as const
			)
		)
	) as Record<PlayerContractQueue, number>;
	const find = (at: number) =>
		findRowsPage<PlayerContractDoc>(
			PlayerContractModel,
			filterOf(tab, reported),
			searchWords(q),
			{ fields: SEARCH_FIELDS },
			{
				limit: PAGE,
				skip: (at - 1) * PAGE,
				sort: sort === "queue" ? SORT[tab] : ASKED_SORT[sort],
			}
		);
	const [asked, total] = await find(page);
	const pages = Math.max(1, Math.ceil(total / PAGE));
	const current = Math.min(page, pages);
	// A page past the end (an old link) shows the last one.
	const docs = current === page ? asked : (await find(current))[0];
	const summaries = await toSummaries(docs, now);
	return {
		counts,
		items: summaries.map((s, i) => {
			const pc = docs[i] as PlayerContractDoc;
			return {
				...s,
				ledger: toLedger(pc),
				reports: reports.get(s.id) ?? 0,
				review: pc.review?.reviewedAt
					? {
							reason: pc.review.reason ?? "",
							reviewedAt: pc.review.reviewedAt.toISOString(),
							reviewer: pc.review.reviewerName ?? "",
						}
					: null,
			};
		}),
		page: current,
		pages,
		total,
	};
}
