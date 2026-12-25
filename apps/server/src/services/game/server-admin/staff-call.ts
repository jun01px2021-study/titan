// A player calls staff from the game (`!calladmin`, #1875). The call is kept as
// a player report, where staff already work (/admin/reports), and posted once in
// the staff tickets channel as the titan.tf bot, with a link to join.
//
// The wait between two calls and the "one alert per player" rule are windows in
// the shared rate limit store, so they hold across restarts and API instances.
// When nothing reached Discord both are given back: the player may try again.
import { REPORTS_PATH } from "@hype/contracts/admin-reports";
import {
	GamePresenceModel,
	PlayerReportModel,
	RateLimitModel,
	SupportReportModel,
	TICKET_STATUS,
} from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";
import {
	STAFF_CALL_TARGET_SECONDS,
	STAFF_CALL_WAIT_SECONDS,
	type StaffCallBody,
	type StaffCallResponse,
} from "@hype/game-contract";

import { HttpError } from "../../../lib/errors";
import { hitMongo } from "../../../lib/rate-limit";
import { shortLivedWrite } from "../../../lib/short-lived-write";
import { absoluteSiteUrl } from "../../../lib/site";
import { cardMessage } from "../../discord-feeds/card";
import {
	type PostDeps,
	type PostResult,
	postToFeed,
} from "../../discord-feeds/post";
import { discordText } from "../../discord-feeds/text";
import { type Actor, openTicket } from "../../support/tickets";
import type { GameServerCtx } from "../core/types";

const RED = 0xdc_26_26;
/** An alert this old is no longer about what happens on the server. */
const STALE_MS = 15 * 60_000;
/** Who left this long ago may still be reported; the caller has to be there. */
const TARGET_GONE_SECONDS = 600;
const CALLER_GONE_SECONDS = 60;

type CalledServer = Pick<GameServerCtx, "_id" | "name">;

/** The player's session on the server: open, or ended less than `seconds` ago. */
const sessionOn = (
	server: CalledServer,
	steamId: string,
	seconds: number,
	now: Date
) =>
	GamePresenceModel.findOne({
		$or: [
			{ endedAt: null },
			{ endedAt: { $gte: new Date(now.getTime() - seconds * 1000) } },
		],
		serverId: server._id,
		steamId,
	})
		.sort({ startedAt: -1 })
		.select({ userId: 1 })
		.lean();

/** Takes the window of `key`. `mine` for the one who opened it. */
async function claim(
	key: string,
	seconds: number
): Promise<{ mine: boolean; waitSeconds: number }> {
	const { count, resetAt } = await hitMongo(key, seconds * 1000);
	const left = Math.ceil((resetAt - Date.now()) / 1000);
	return { mine: count === 1, waitSeconds: Math.max(1, left) };
}

const release = (keys: string[]) =>
	RateLimitModel.deleteMany({ key: { $in: keys } }, shortLivedWrite());

/** The Discord message of a call from the server staff know as `server.name`. */
export function staffCallMessage(
	server: { _id: unknown; name: string },
	call: StaffCallBody,
	report: number,
	at: Date
): Record<string, unknown> {
	const player = (name: string, steamId: string) =>
		`[${discordText(name, 200) || steamId}](${absoluteSiteUrl(`/u/${steamId}`)})`;
	const join = absoluteSiteUrl(`/api/servers/${String(server._id)}/connect`);
	return cardMessage({
		author: server.name,
		color: RED,
		description: [
			`**Player:** ${player(call.targetName, call.targetSteamId)} (${call.targetSteamId})`,
			`**Reason:** ${discordText(call.reason, 500)}`,
			`**Called by:** ${player(call.callerName, call.callerSteamId)}`,
			`**Map:** ${discordText(call.map, 200) || "unknown"}`,
			"",
			`[Join the server](${join})`,
		].join("\n"),
		timestamp: at,
		title: `A player calls staff (report #${report})`,
		url: `${REPORTS_PATH}/${report}`,
	});
}

/** The call as a player report. A retry after a failed alert keeps the first one. */
async function keepReport(
	server: CalledServer,
	actor: Actor,
	call: StaffCallBody,
	now: Date
): Promise<number> {
	const kept = await PlayerReportModel.findOne({
		createdAt: {
			$gte: new Date(now.getTime() - STAFF_CALL_TARGET_SECONDS * 1000),
		},
		"ref.id": call.targetSteamId,
		"ref.type": "player",
		source: "game",
		status: TICKET_STATUS.open,
		userId: actor.userId,
	})
		.select({ number: 1 })
		.lean();
	if (kept) {
		return kept.number;
	}
	const name = call.targetName || call.targetSteamId;
	const subject = `Player Report (${name})`;
	const ticket = await withTransaction(async (session) => {
		const t = await openTicket({
			actor,
			category: "Player Report",
			message: `**Player Information**\n\n[${discordText(name, 200)}](${absoluteSiteUrl(`/u/${call.targetSteamId}`)}) (${call.targetSteamId})\n\n\n\n**Evidence**\n\nCalled staff from the game on ${discordText(server.name, 200)}, map ${discordText(call.map, 200) || "unknown"}.\n\n\n\n**Details**\n\n${discordText(call.reason, 500)}`,
			ref: { id: call.targetSteamId, type: "player" },
			session,
			source: "game",
			subject,
		});
		await SupportReportModel.create(
			[
				{
					kind: "player",
					steamId: call.callerSteamId,
					ticketId: t._id,
					type: subject,
					userId: actor.userId,
				},
			],
			{ session }
		);
		return t;
	});
	return ticket.number;
}

/** What the player reads. `unknown`: Discord may or may not have it, so not "sent". */
const RESULTS: Record<PostResult, "failed" | "queued" | "sent"> = {
	duplicate: "sent",
	failed: "failed",
	off: "failed",
	queued: "queued",
	sent: "sent",
	unknown: "failed",
};

/** One call. The answer says what staff really got, never more. */
export async function callStaff(
	server: CalledServer,
	call: StaffCallBody,
	deps: PostDeps = {}
): Promise<StaffCallResponse> {
	const now = deps.now ?? new Date();
	const [caller, target] = await Promise.all([
		sessionOn(server, call.callerSteamId, CALLER_GONE_SECONDS, now),
		sessionOn(server, call.targetSteamId, TARGET_GONE_SECONDS, now),
	]);
	if (!(caller && target)) {
		throw new HttpError(403, "NOT_PRESENT", "Player is not on this server");
	}
	const callerKey = `staff-call:by:${call.callerSteamId}`;
	const targetKey = `staff-call:for:${String(server._id)}:${call.targetSteamId}`;
	const mine = await claim(callerKey, STAFF_CALL_WAIT_SECONDS);
	if (!mine.mine) {
		return { report: null, result: "wait", waitSeconds: mine.waitSeconds };
	}
	const first = await claim(targetKey, STAFF_CALL_TARGET_SECONDS);
	if (!first.mine) {
		// This call told nobody, so it does not cost the player their turn.
		await release([callerKey]);
		return { report: null, result: "duplicate", waitSeconds: 0 };
	}
	let posted: PostResult = "failed";
	try {
		const actor: Actor = {
			name: call.callerName,
			role: "user",
			steamId: call.callerSteamId,
			userId: String(caller.userId),
		};
		const report = await keepReport(server, actor, call, now);
		posted = await postToFeed(
			"tickets",
			// The claim of the player is what stops a second alert; the time lets a
			// call that Discord refused be tried again.
			`staff-call:${report}:${now.getTime()}`,
			staffCallMessage(server, call, report, now),
			{ staleAt: new Date(now.getTime() + STALE_MS) },
			deps
		);
		const open = posted === "failed" || posted === "off";
		return {
			report,
			result: RESULTS[posted],
			waitSeconds: open ? 0 : mine.waitSeconds,
		};
	} finally {
		if (posted === "failed" || posted === "off") {
			await release([callerKey, targetKey]);
		}
	}
}
