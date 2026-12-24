// What went wrong on Discord, on the staff board (#497): answers to a ticket
// the bot could not hand to the player, and posts of the site's own feeds that
// did not arrive. Read only: a relay is dropped after a week and a feed post
// is never sent twice, so there is nothing to change on the row itself. The
// text of an answer and the player's Discord id stay out of the card.
import {
	type DiscordFeed,
	DiscordFeedPostModel,
	SupportRelayModel,
	TICKET_STATUS,
} from "@hype/db";

import { CASE_STORES, type CaseKind, MOVED_STORES } from "../../support/cases";
import { caseHref } from "./cases";
import { type BoardItem, type BoardPart, doneSince } from "./item";

/** A reply the bot has not picked up after this is late. */
const LATE_MS = 60 * 60_000;
/** Answers looked at, newest first. */
const MAX_RELAYS = 500;

const EMPTY = {
	assignees: [],
	issue: null,
	labels: [],
	moves: [],
	priority: null,
	source: "discord",
	urgent: false,
} satisfies Partial<BoardItem>;

interface RelayRow {
	createdAt: Date;
	state: "failed" | "pending";
	ticketNumber: number;
}

/** The open records with these numbers, by number. */
async function openKinds(numbers: number[]): Promise<Map<number, CaseKind>> {
	const kinds = new Map<number, CaseKind>();
	// Tickets first: the old ticket copy of a moved record gives way to it.
	for (const { kind, records } of [CASE_STORES.ticket, ...MOVED_STORES]) {
		// biome-ignore lint/performance/noAwaitInLoops: five small reads, the later ones win
		const rows = await records
			.find({ number: { $in: numbers } }, { number: 1, status: 1 })
			.lean<{ number: number; status: number }[]>();
		for (const row of rows) {
			if (row.status === TICKET_STATUS.closed) {
				kinds.delete(row.number);
			} else {
				kinds.set(row.number, kind);
			}
		}
	}
	return kinds;
}

/**
 * One card per open record whose newest Discord answer failed or is late. A
 * newer one that was sent, or a closed record, needs nobody.
 */
async function readRelays(now: Date): Promise<BoardItem[]> {
	const rows = await SupportRelayModel.find(
		{
			$or: [
				{ state: "failed" },
				{
					createdAt: { $lt: new Date(now.getTime() - LATE_MS) },
					state: "pending",
				},
			],
			channel: "discord",
			ticketNumber: { $gt: 0 },
		},
		{ createdAt: 1, state: 1, ticketNumber: 1 }
	)
		.sort({ createdAt: -1 })
		.limit(MAX_RELAYS)
		.lean<RelayRow[]>();
	const newest = new Map<number, RelayRow>();
	for (const row of rows) {
		if (!newest.has(row.ticketNumber)) {
			newest.set(row.ticketNumber, row);
		}
	}
	const numbers = [...newest.keys()];
	const [kinds, sent] = await Promise.all([
		openKinds(numbers),
		SupportRelayModel.aggregate<{ _id: number; last: Date }>([
			{
				$match: {
					channel: "discord",
					state: "sent",
					ticketNumber: { $in: numbers },
				},
			},
			{ $group: { _id: "$ticketNumber", last: { $max: "$createdAt" } } },
		]),
	]);
	const lastSent = new Map(sent.map((s) => [s._id, s.last.getTime()]));
	return [...newest.values()].flatMap((row): BoardItem[] => {
		const number = row.ticketNumber;
		const kind = kinds.get(number);
		if (!kind || (lastSent.get(number) ?? 0) > row.createdAt.getTime()) {
			return [];
		}
		const failed = row.state === "failed";
		const label = `${CASE_STORES[kind].name} #${number}`;
		return [
			{
				...EMPTY,
				column: failed ? "new" : "waiting",
				detail: failed
					? "The bot could not send it. The player may block messages."
					: "The bot has not sent it yet.",
				href: caseHref(kind, number),
				key: `relay:${number}`,
				kind: "relay",
				label,
				number,
				title: failed
					? "An answer did not reach the player on Discord"
					: "An answer waits for the Discord bot",
				updatedAt: row.createdAt.toISOString(),
				where: failed
					? "Answer again on its page, or close it there."
					: "Sent by itself once the bot is back.",
			},
		];
	});
}

const FEED_NAMES: Record<DiscordFeed, string> = {
	activity: "Activity",
	announcements: "Announcements",
	casino: "Casino",
	challenges: "Challenges",
	events: "Events",
	forum: "Forum",
	raids: "Raids",
	seeds: "Seed requests",
	"steam-group": "Steam group",
	"tf2-news": "TF2 news",
	tickets: "Staff alerts",
	votes: "Votes",
	x: "X",
};

const FEED_STATES = {
	failed: {
		column: "new",
		title: "did not arrive on Discord",
		where: "Post it by hand on the Discord page if it still matters.",
	},
	queued: {
		column: "waiting",
		title: "wait for Discord",
		where: "Titan tries again by itself.",
	},
	unknown: {
		column: "new",
		title: "may not have arrived on Discord",
		where: "Look in the channel, and post it by hand if it is missing.",
	},
} as const;
type FeedState = keyof typeof FEED_STATES;

interface FeedRow {
	_id: { feed: DiscordFeed; state: FeedState };
	count: number;
	last: Date;
	/** Highest HTTP status Discord refused one with. */
	status: number | null;
}

/** One card per feed and state: a feed that is down fails many posts. */
async function readFeeds(now: Date): Promise<BoardItem[]> {
	const rows = await DiscordFeedPostModel.aggregate<FeedRow>([
		{
			$match: {
				createdAt: { $gte: doneSince(now) },
				state: { $in: Object.keys(FEED_STATES) },
			},
		},
		{
			$group: {
				_id: { feed: "$feed", state: "$state" },
				count: { $sum: 1 },
				last: { $max: "$updatedAt" },
				status: { $max: "$lastStatus" },
			},
		},
	]);
	return rows.map(
		({ _id: { feed, state }, count, last, status }): BoardItem => {
			const { column, title, where } = FEED_STATES[state];
			return {
				...EMPTY,
				column,
				detail: status ? `Discord answered with error ${status}.` : null,
				href: state === "queued" ? null : "/admin/discord",
				key: `feed:${feed}:${state}`,
				kind: "feed",
				label: `${FEED_NAMES[feed]} feed`,
				number: null,
				title: `${count === 1 ? "1 post" : `${count} posts`} ${
					count === 1 && state === "queued" ? "waits for Discord" : title
				}`,
				updatedAt: last.toISOString(),
				where,
			};
		}
	);
}

export async function readDiscord(now = new Date()): Promise<BoardPart> {
	const [relays, feeds] = await Promise.all([readRelays(now), readFeeds(now)]);
	return { cut: [], items: [...relays, ...feeds] };
}
