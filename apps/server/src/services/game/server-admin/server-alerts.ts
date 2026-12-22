// The one alert path of checks on a game server (#410, #412): a check that is
// active keeps a `GameAlert` open (admin game-API page) and is posted once in
// the staff tickets channel, the one ticket alerts use (support/discord.ts);
// one that is not closes it. A new check only builds a `ServerCheck` and
// passes it here. Posts are limited like job alerts: at most one an hour per
// server and kind, claimed on the job's `JobRun`, so replicas and restarts
// share the limit.
import { type GameAlertKind, GameAlertModel, type mongoose } from "@hype/db";

import { claimJobAlert } from "../../../jobs/alert";
import { logEvent } from "../../../lib/request-log";
import { cardMessage } from "../../discord-feeds/card";
import { type PostResult, postToFeed } from "../../discord-feeds/post";
import { discordText } from "../../discord-feeds/text";

type Id = mongoose.Types.ObjectId;

const RED = 0xdc_26_26;
/** A post Discord could not take by then is old news. */
const POST_STALE_MS = 60 * 60_000;
const UPPER_CASE = /[A-Z]/g;

export interface ServerCheck {
	active: boolean;
	/**
	 * When it happened, for something that can happen again while its alert is
	 * open: later than the last post, it is posted again.
	 */
	at?: Date;
	/** Kept on the alert (`GameAlert.data`). */
	data?: Record<string, unknown>;
	kind: GameAlertKind;
	/** What staff read, after the server's name. */
	message: string;
	serverId: Id;
	/** The server as staff know it. */
	serverName: string;
}

export interface ServerAlertDeps {
	claim?: (job: string, kind: string, now: number) => Promise<boolean>;
	/** Sends one Discord message to staff; default: the tickets channel. */
	post?: (key: string, body: Record<string, unknown>) => Promise<PostResult>;
}

export interface ServerAlertSummary {
	/** Alerts closed by this run. */
	closed: number;
	/** Checks that are active now. */
	open: number;
	/** Alerts opened by this run. */
	opened: number;
	/** Alerts posted to staff by this run. */
	posted: number;
}

/** Claim key of a server and kind (jobs/alert.ts takes 40 characters). */
const claimKey = (kind: GameAlertKind, serverId: Id): string =>
	`${kind.replace(UPPER_CASE, (c) => `-${c.toLowerCase()}`)}-${String(serverId)}`;

const postToStaff =
	(now: Date) => (key: string, body: Record<string, unknown>) =>
		postToFeed(
			"tickets",
			key,
			body,
			{ staleAt: new Date(now.getTime() + POST_STALE_MS) },
			{ now }
		);

/** Opens or refreshes the alert of an active check. */
async function openAlert(
	check: ServerCheck
): Promise<{ id: Id; opened: boolean; postedAt: Date | null }> {
	const filter = {
		kind: check.kind,
		resolvedAt: null,
		serverId: check.serverId,
	};
	const data = Object.fromEntries(
		Object.entries(check.data ?? {}).map(([key, value]) => [
			`data.${key}`,
			value,
		])
	);
	const row = await GameAlertModel.findOneAndUpdate(
		filter,
		{
			$set: { ...data, message: check.message },
			$setOnInsert: { "data.postedAt": null },
		},
		{ returnDocument: "before", upsert: true }
	).lean<{ data?: { postedAt?: Date | null } }>();
	const open = await GameAlertModel.findOne(filter, { _id: 1 }).lean<{
		_id: Id;
	}>();
	if (!open) {
		throw new Error(`The ${check.kind} alert closed while it was opened`);
	}
	return {
		id: open._id,
		opened: row === null,
		postedAt: row?.data?.postedAt ?? null,
	};
}

/** Posts the due alerts as one message; false when Discord did not get it. */
async function postAlerts(
	job: string,
	due: ServerCheck[],
	now: Date,
	post: NonNullable<ServerAlertDeps["post"]>
): Promise<boolean> {
	const body = cardMessage({
		color: RED,
		description: due
			.map(
				(check) =>
					`**${discordText(check.serverName, 100)}**: ${discordText(check.message, 400)}`
			)
			.join("\n"),
		timestamp: now,
		title: due.length === 1 ? "Game server alert" : "Game server alerts",
		url: "/admin/servers/game-api",
	});
	try {
		const result = await post(`${job}:${now.toISOString()}`, body);
		// "queued" is sent by the retry job; "unknown" may have arrived.
		return result !== "off" && result !== "failed";
	} catch (error) {
		logEvent("error", { action: "game.server-alert.not-sent", job }, error);
		return false;
	}
}

/** Bring the servers' alerts in line with `checks` and tell staff what is new. */
export async function applyServerChecks(
	job: string,
	checks: ServerCheck[],
	now: Date,
	{ claim = claimJobAlert, post = postToStaff(now) }: ServerAlertDeps = {}
): Promise<ServerAlertSummary> {
	const summary: ServerAlertSummary = {
		closed: 0,
		open: 0,
		opened: 0,
		posted: 0,
	};
	const due: { check: ServerCheck; id: Id }[] = [];
	for (const check of checks) {
		if (!check.active) {
			// biome-ignore lint/performance/noAwaitInLoops: a handful of servers
			const closed = await GameAlertModel.updateMany(
				{ kind: check.kind, resolvedAt: null, serverId: check.serverId },
				{ $set: { resolvedAt: now } }
			);
			summary.closed += closed.modifiedCount;
			continue;
		}
		const { id, opened, postedAt } = await openAlert(check);
		summary.open += 1;
		if (opened) {
			summary.opened += 1;
			logEvent("warn", {
				action: "game.server-alert",
				job,
				kind: check.kind,
				reason: check.message,
				server: check.serverName,
			});
		}
		const news = !postedAt || (check.at && check.at > new Date(postedAt));
		if (
			news &&
			(await claim(job, claimKey(check.kind, check.serverId), now.getTime()))
		) {
			due.push({ check, id });
		}
	}
	const sent =
		due.length > 0 &&
		(await postAlerts(
			job,
			due.map(({ check }) => check),
			now,
			post
		));
	if (sent) {
		await GameAlertModel.updateMany(
			{ _id: { $in: due.map(({ id }) => id) } },
			{ $set: { "data.postedAt": now } }
		);
		summary.posted = due.length;
	}
	return summary;
}
