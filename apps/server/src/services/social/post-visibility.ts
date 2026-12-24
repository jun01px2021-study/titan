// Which posts the activity feeds may show.
//
// A system post's text is built from stored fields (`describeSystemPost()` in
// ./system-posts.ts). Imported legacy rows can lack them: a row with no
// `payload` reads "The 0th safe currently has $0" or "Lottery # currently
// has $0". Every feed query (Everything, the home Recent and Trending tabs,
// profile timelines, polling for new posts, the latest post id) adds
// `displayablePostFilter()` through `feedFilter()`, so such rows never take a
// page slot and pages stay full.
//
// Counts that score or total activity (the Activity Score, the statistics
// page) still count these posts: they are real events, only their text is
// missing.
//
// A single post page (`GET /posts/:id`) uses `isDisplayablePost()`, the same
// rule on one loaded row, so a direct link never shows that text either.
//
// It is a query over the stored fields, not a list of hidden posts: once the
// import backfills a post's payload, the post matches and shows again with no
// code change.
import type { PostKind } from "@hype/db";

/**
 * Per kind, the stored fields its headline is built from. A post shows when
 * at least one of them holds a value (present, not null, not "", not 0: no
 * safe, lottery, challenge or month count is numbered 0, and 0 is what
 * `describeSystemPost()` falls back to). An empty list: the kind needs none
 * (user text, news items, a new safe, the row of a page's comments).
 */
export const DISPLAY_FIELDS: Readonly<Record<PostKind, readonly string[]>> = {
	achievement: ["payload.goals"],
	advent_done: ["payload.year"],
	anniversary: ["payload.years"],
	battlepass_done: ["payload.name"],
	big_purchase: ["payload.what"],
	birthday: ["payload.steamId"],
	blog: ["refId", "payload.blogId", "payload.legacyBlogId"],
	bounty_head: ["payload.things"],
	card_set_done: ["payload.things"],
	climb_best: ["payload.floor"],
	coinflip_win: ["payload.coins", "payload.valueCents"],
	collection_done: ["payload.things"],
	community_challenge_completed: ["payload.challengeId", "payload.name"],
	community_challenge_overtime: ["payload.challengeId", "payload.name"],
	community_challenge_started: ["payload.challengeId", "payload.name"],
	community_place: ["payload.rank"],
	contract_done: ["payload.things"],
	daily_raid: ["payload.gamemode"],
	flair_unlocked: ["payload.things"],
	giveaway: ["payload.giveawayId", "payload.title", "payload.hostName"],
	guild_contract: ["payload.tag", "payload.name"],
	guild_founded: ["payload.tag", "payload.name"],
	guild_joined: ["payload.tag", "payload.name"],
	guild_owner: ["payload.tag", "payload.name"],
	guild_renamed: ["payload.tag", "payload.name"],
	item_crafted: ["payload.things"],
	jackpot_win: ["payload.coins", "payload.valueCents"],
	legend_defeated: ["payload.legend"],
	level_up: ["payload.level"],
	lfg: ["payload.partyName"],
	loadout_shared: ["payload.things"],
	lottery_contribution: ["payload.items"],
	lottery_status: ["payload.lotteryId"],
	lottery_winner: ["payload.lotteryId"],
	marriage: ["payload.accepterSteamId", "payload.accepterName"],
	medal_earned: ["payload.things"],
	mission_done: ["payload.things"],
	mystery_box: ["payload.boxId", "payload.name"],
	news: [],
	pack_done: ["payload.things"],
	page: [],
	patch: ["refId", "payload.patchId", "payload.legacyPatchId"],
	playtime: ["payload.hours"],
	plus_donation: ["payload.months"],
	rare_drop: ["payload.items"],
	rebirth: ["payload.to"],
	reputation: ["payload.count"],
	safe_exploded: ["payload.safeNumber"],
	safe_new: [],
	safe_status: ["payload.safeNumber"],
	safe_unlocked: ["payload.safeNumber"],
	santa_opened: ["payload.things"],
	screenshot_shared: ["payload.things"],
	season_place: ["payload.season"],
	season_top: ["payload.season"],
	secret_santa: ["payload.year"],
	thread_new: ["payload.things"],
	title_won: ["payload.titles"],
	tournament_top: ["payload.name"],
	trade_posted: ["payload.things"],
	trade_sold: ["payload.things"],
	unusual_drop: ["payload.items"],
	user: [],
	vote_accepted: ["payload.things"],
	weapon_kept: ["payload.items"],
	workshop_accepted: ["payload.things"],
};

/** The values that count as missing (an absent field matches null). */
const MISSING: readonly unknown[] = [null, "", 0];

/** Matches a field that is missing, null, "" or 0. */
const EMPTY = { $in: MISSING };

/** One clause per kind that needs fields: that kind with every one of them empty. */
const UNDISPLAYABLE = Object.entries(DISPLAY_FIELDS)
	.filter(([, fields]) => fields.length > 0)
	.map(([kind, fields]) => ({
		kind,
		...Object.fromEntries(fields.map((field) => [field, EMPTY])),
	}));

/**
 * Posts whose headline can be built. Uses `$nor` (no other feed filter
 * does), so spreading it next to a cursor's or poll's `$or`, or the news
 * filter's `kind`, keeps both.
 */
export function displayablePostFilter(): {
	$nor: Record<string, unknown>[];
} {
	return { $nor: UNDISPLAYABLE.map((clause) => ({ ...clause })) };
}

/** Value at a dotted path ("payload.safeNumber"), undefined when absent. */
function valueAt(doc: Record<string, unknown>, path: string): unknown {
	let value: unknown = doc;
	for (const key of path.split(".")) {
		if (value === null || typeof value !== "object") {
			return undefined;
		}
		value = (value as Record<string, unknown>)[key];
	}
	return value;
}

/** `displayablePostFilter()` for one loaded post. */
export function isDisplayablePost(doc: {
	kind?: string | null;
	payload?: unknown;
	refId?: unknown;
}): boolean {
	const fields = DISPLAY_FIELDS[(doc.kind ?? "user") as PostKind] ?? [];
	return (
		fields.length === 0 ||
		fields.some((field) => {
			const value = valueAt(doc as Record<string, unknown>, field);
			return value !== undefined && !MISSING.includes(value);
		})
	);
}
