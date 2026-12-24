// What the pages of sponsored quests read: the form's options, the sponsor's
// own quests, and the staff page (/admin/progression/sponsored-quests).
import {
	SPONSORED_QUEST_QUEUES,
	type SponsoredQuestMine,
	type SponsoredQuestOptions,
	type SponsoredQuestQueue,
	type SponsoredQuestQueuePage,
	type SponsoredQuestQueueQuery,
} from "@hype/contracts/sponsored-quests";
import { mongoose, ProfileModel, SponsoredQuestModel } from "@hype/db";

import { searchWords } from "../core/list-search";
import { findRowsPage } from "../core/list-search-rows";
import { standingOf } from "../player-contracts/gates";
import { openQuestsOf } from "./create";
import { toSummaries } from "./dto";
import type { SponsoredQuestDoc } from "./money";
import { NO_TARGET, sponsorReasons, sponsorTargets } from "./sponsors";

const PAGE = 25;
const MINE = 50;

const STATUS_OF = {
	ended: ["ended", "cancelled", "rejected", "taken_down"],
	live: ["live"],
	pending: ["pending"],
} as const;

/** Pending: the one that waits longest first. */
const SORT = {
	ended: { closedAt: -1, _id: -1 },
	live: { publishedAt: -1, _id: -1 },
	pending: { createdAt: 1, _id: 1 },
} as const;

/** What the search reads: the text, the server and the player. */
const SEARCH_FIELDS = [
	"description",
	"objective",
	"serverName",
	"userName",
	"steamId",
];

export async function sponsoredQuestOptions(
	userId: string,
	now = new Date()
): Promise<SponsoredQuestOptions> {
	const standing = await standingOf(userId, now);
	if (!standing) {
		return {
			balanceCents: 0,
			open: 0,
			reasons: ["Profile not found."],
			targets: [],
		};
	}
	const id = new mongoose.Types.ObjectId(userId);
	const [targets, open, profile] = await Promise.all([
		sponsorTargets(standing, now),
		openQuestsOf(id),
		ProfileModel.findOne({ userId: id }, { credits: 1 }).lean(),
	]);
	return {
		balanceCents: profile?.credits ?? 0,
		open,
		reasons: [
			...(targets.length === 0 ? [NO_TARGET] : []),
			...sponsorReasons(standing),
		],
		targets,
	};
}

export async function mySponsoredQuests(
	userId: string
): Promise<SponsoredQuestMine> {
	const rows = await SponsoredQuestModel.find({
		userId: new mongoose.Types.ObjectId(userId),
	})
		.sort({ createdAt: -1, _id: -1 })
		.limit(MINE)
		.lean<SponsoredQuestDoc[]>();
	return { items: await toSummaries(rows) };
}

const inQueue = (tab: SponsoredQuestQueue) => ({
	status: { $in: [...STATUS_OF[tab]] },
});

/** One page of a tab. The tabs' counts ignore the search. */
export async function sponsoredQuestQueue({
	page,
	q,
	tab,
}: SponsoredQuestQueueQuery): Promise<SponsoredQuestQueuePage> {
	const counts = Object.fromEntries(
		await Promise.all(
			SPONSORED_QUEST_QUEUES.map(
				async (t) =>
					[t, await SponsoredQuestModel.countDocuments(inQueue(t))] as const
			)
		)
	) as Record<SponsoredQuestQueue, number>;
	const find = (at: number) =>
		findRowsPage<SponsoredQuestDoc>(
			SponsoredQuestModel,
			inQueue(tab),
			searchWords(q),
			{ fields: SEARCH_FIELDS },
			{ limit: PAGE, skip: (at - 1) * PAGE, sort: SORT[tab] }
		);
	const [asked, total] = await find(page);
	const pages = Math.max(1, Math.ceil(total / PAGE));
	const current = Math.min(page, pages);
	// A page past the end (an old link) shows the last one.
	const docs = current === page ? asked : (await find(current))[0];
	return {
		counts,
		items: await toSummaries(docs),
		page: current,
		pages,
		total,
	};
}
