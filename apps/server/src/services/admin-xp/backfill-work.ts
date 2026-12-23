// Admin XP backfill sources for hosted events, game server issues and ban
// appeals answered before ban cases existed (#1202, ./backfill.ts).
//
// - Events: an approved event a staff member hosted pays once it ended. Since
//   player presence is kept (`GamePresence`, 90 days) the live rule applies:
//   at least EVENT_MIN_PLAYERS other humans on its titan server
//   (./sweep-events.ts). Older events have no player count to check, so an
//   approved, ended event pays. The host is the user id, else the host's
//   SteamID (legacy events were imported before many hosts had an account).
// - Server issues: staff game server bug tickets whose GitHub issue was
//   closed as fixed (./sweep-server-issues.ts, needs a GitHub token), and
//   closed ones that never got an issue (the legacy tickets): `ticket:<n>`.
// - Appeals: a decided ban appeal without a ban case pays the staff member
//   whose reply is its last word: `ticket:<n>:<staff id>` (appeals were
//   tickets until #1629 and kept their numbers, so none pays twice).
import { OPEN_BAN_APPEAL_STATUSES } from "@hype/contracts/ban-appeal";
import {
	BanAppealMessageModel,
	BanAppealModel,
	BanReviewModel,
	EventModel,
	GamePresenceModel,
	mongoose,
	SupportTicketModel,
	TICKET_STATUS,
} from "@hype/db";

import { ENV } from "../../env.server";
import { issueLabels } from "../support/github-issue-text";
import {
	type BackfillCollector,
	type BackfillCtx,
	type BackfillStep,
	grantStep,
	sinceFilter,
	staffIdOf,
} from "./backfill";
import {
	EVENT_MIN_PLAYERS,
	eventPlayers,
	eventWindow,
	serverByAddress,
} from "./sweep-events";
import { issueState, serverIssueCandidates } from "./sweep-server-issues";

type ObjectId = mongoose.Types.ObjectId;

const staffOids = (ctx: BackfillCtx) =>
	[...ctx.staff.keys()].map((id) => new mongoose.Types.ObjectId(id));

const staffSteamIds = (ctx: BackfillCtx) => [...ctx.staffBySteamId.keys()];

/** When the oldest player presence still kept starts (null: none kept). */
async function presenceSince(): Promise<Date | null> {
	const first = await GamePresenceModel.findOne({}, { startedAt: 1 })
		.sort({ startedAt: 1 })
		.lean<{ startedAt?: Date | null }>();
	return first?.startedAt ?? null;
}

interface EventRow {
	_id: ObjectId;
	endAt?: Date | null;
	hostId?: ObjectId | null;
	hostSteamId?: string | null;
	serverIp?: string | null;
	startAt: Date;
	title?: string | null;
}

/** Hosted events that ended (source `event`). */
export const collectEvents: BackfillCollector = async (ctx) => {
	const [events, servers, kept] = await Promise.all([
		EventModel.find(
			{
				$or: [
					{ hostId: { $in: staffOids(ctx) } },
					{ hostSteamId: { $in: staffSteamIds(ctx) } },
				],
				deleted: false,
				pending: false,
				startAt: ctx.since
					? { $gte: ctx.since, $lte: ctx.now }
					: { $lte: ctx.now },
			},
			{
				endAt: 1,
				hostId: 1,
				hostSteamId: 1,
				serverIp: 1,
				startAt: 1,
				title: 1,
			}
		).lean<EventRow[]>(),
		serverByAddress(),
		presenceSince(),
	]);
	const steps: BackfillStep[] = [];
	for (const event of events) {
		const host = staffIdOf(ctx, event.hostId, event.hostSteamId);
		const window = eventWindow(event);
		if (!host || window.end > ctx.now) {
			continue;
		}
		const server = event.serverIp ? servers.get(event.serverIp) : undefined;
		const title = event.title || String(event._id);
		let reason = `hosted event "${title}" (before player counts were kept)`;
		if (kept && window.start >= kept) {
			if (!server) {
				continue;
			}
			// biome-ignore lint/performance/noAwaitInLoops: one presence count at a time keeps the load flat
			const players = await eventPlayers(server._id, window, event.hostSteamId);
			if (players < EVENT_MIN_PLAYERS) {
				continue;
			}
			reason = `hosted event "${title}" (${players} players)`;
		}
		steps.push(
			grantStep({
				at: window.end,
				reason,
				source: "event",
				sourceId: String(event._id),
				userId: host,
				where: server ? server.alias || server.address : "Website",
			})
		);
	}
	return steps;
};

/** Staff game server issues closed as fixed on GitHub. */
async function githubIssueSteps(ctx: BackfillCtx): Promise<BackfillStep[]> {
	if (!(ctx.issues.token ?? ENV.GITHUB_ISSUES_TOKEN)) {
		ctx.notes.push("GitHub server issues skipped: no GITHUB_ISSUES_TOKEN");
		return [];
	}
	const rows = await serverIssueCandidates(ctx.since);
	const steps: BackfillStep[] = [];
	let unread = 0;
	for (const ticket of rows) {
		if (ctx.issues.signal?.aborted) {
			break;
		}
		// biome-ignore lint/performance/noAwaitInLoops: one GitHub call at a time (rate limits)
		const state = await issueState(ctx.issues, ticket.github.issue).catch(
			() => null
		);
		if (!state) {
			unread += 1;
		} else if (state.fixed) {
			const sourceId = String(ticket.github.issue);
			steps.push(
				grantStep({
					at: state.closedAt ?? ctx.now,
					reason: `game server issue #${sourceId} fixed (ticket #${ticket.number})`,
					source: "server_issue",
					sourceId,
					userId: String(ticket.userId),
				})
			);
		}
	}
	if (unread > 0) {
		ctx.notes.push(`${unread} server issues not read from GitHub`);
	}
	return steps;
}

/** Closed staff game server bug tickets that never got a GitHub issue. */
async function ticketIssueSteps(ctx: BackfillCtx): Promise<BackfillStep[]> {
	const rows = await SupportTicketModel.find(
		{
			$or: [
				{ userId: { $in: staffOids(ctx) } },
				{ steamId: { $in: staffSteamIds(ctx) } },
			],
			"github.issue": { $exists: false },
			status: TICKET_STATUS.closed,
			...sinceFilter(ctx, "updatedAt"),
		},
		{ category: 1, number: 1, source: 1, steamId: 1, updatedAt: 1, userId: 1 }
	).lean<
		{
			category: string;
			number: number;
			source?: string | null;
			steamId?: string | null;
			updatedAt: Date;
			userId: ObjectId;
		}[]
	>();
	return rows.flatMap((t) => {
		const by = staffIdOf(ctx, t.userId, t.steamId);
		if (!(by && issueLabels(t).includes("area:game-server"))) {
			return [];
		}
		return [
			grantStep({
				at: t.updatedAt,
				reason: `reported a game server issue (ticket #${t.number}, closed)`,
				source: "server_issue",
				sourceId: `ticket:${t.number}`,
				userId: by,
			}),
		];
	});
}

/** Staff game server issues (source `server_issue`). */
export const collectServerIssues: BackfillCollector = async (ctx) => [
	...(await githubIssueSteps(ctx)),
	...(await ticketIssueSteps(ctx)),
];

interface AppealWord {
	_id: ObjectId;
	at: Date;
	staff?: boolean | null;
	steamId?: string | null;
	userId?: ObjectId | null;
}

/** Decided ban appeals without a ban case: the staff member with the last word. */
export const collectAppeals: BackfillCollector = async (ctx) => {
	const [appeals, cased] = await Promise.all([
		BanAppealModel.find(
			{
				status: { $nin: [...OPEN_BAN_APPEAL_STATUSES] },
				...sinceFilter(ctx, "updatedAt"),
			},
			{ number: 1, steamId: 1, userId: 1 }
		).lean<
			{
				_id: ObjectId;
				number: number;
				steamId?: string | null;
				userId: ObjectId;
			}[]
		>(),
		BanReviewModel.distinct("ticketNumber", { ticketNumber: { $ne: null } }),
	]);
	const withCase = new Set(cased.map(Number));
	const open = appeals.filter((a) => !withCase.has(a.number));
	const words = await BanAppealMessageModel.aggregate<AppealWord>([
		{ $match: { appealId: { $in: open.map((a) => a._id) } } },
		{ $sort: { createdAt: -1, _id: -1 } },
		{
			$group: {
				_id: "$appealId",
				at: { $first: "$createdAt" },
				staff: { $first: "$staff" },
				steamId: { $first: "$steamId" },
				userId: { $first: "$userId" },
			},
		},
	]);
	const last = new Map(words.map((w) => [String(w._id), w]));
	return open.flatMap((a) => {
		const word = last.get(String(a._id));
		const by = word?.staff ? staffIdOf(ctx, word.userId, word.steamId) : null;
		if (!(word && by)) {
			return [];
		}
		return [
			grantStep({
				at: word.at,
				reason: `answered ban appeal #${a.number}`,
				source: "appeal",
				sourceId: `ticket:${a.number}:${by}`,
				target: { steamId: a.steamId ?? null, userId: a.userId },
				userId: by,
			}),
		];
	});
};

export const WORK_COLLECTORS: readonly BackfillCollector[] = [
	collectEvents,
	collectServerIssues,
	collectAppeals,
];
