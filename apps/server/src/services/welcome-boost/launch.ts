// The launch of the welcome boost (#1716): a first join, or a return after the
// break, in the 7 days before it gets the full boost from the launch on.
// `bun run --cwd apps/server welcome-boost:launch [--write]`.
import {
	ProfileModel,
	SERVERS_CONFIG_KEY,
	ServerConnectModel,
	ServersConfigModel,
	WelcomeBoostModel,
} from "@hype/db";
import { isDuplicateKeyError } from "@hype/db/lib/errors";
import { withTransaction } from "@hype/db/lib/tx";

import {
	type BoostPlayer,
	DAY_MS,
	giveWelcomeBoost,
	welcomeBoostKind,
} from "./give";
import { playHistory } from "./history";
import { welcomeBoostRules } from "./rules";

const WINDOW_DAYS = 7;

export interface LaunchReport {
	/** Already have a boost: an earlier run, or a join after the launch. */
	already: number;
	/** Players who joined a server in the 7 days. */
	joined: number;
	launch: Date;
	/** First join ever. */
	new: number;
	/** Joined, but the account is gone. */
	noAccount: number;
	/** Played within the break: no boost. */
	played: number;
	/** Back after the break, `unknown` included. */
	returning: number;
	/** Of `returning`: an older account without any date of a game. */
	unknown: number;
	/** Boosts written by this run. */
	written: number;
}

/**
 * Counts, and with `write` turns the boost on and gives it. Safe to run
 * again: a later run keeps the launch time of the first one and skips every
 * account that has a boost.
 */
export async function launchWelcomeBoost(
	opts: { now?: Date; write?: boolean } = {}
): Promise<LaunchReport> {
	const { now = new Date(), write = false } = opts;
	const first = await WelcomeBoostModel.findOne({ fromLaunch: true })
		.sort({ startsAt: 1 })
		.lean<{ startsAt: Date }>();
	const launch = first?.startsAt ?? now;
	const rules = { ...(await welcomeBoostRules()), enabled: true };
	if (write) {
		// On first: whoever joins from now on gets it with the join.
		await ServersConfigModel.updateOne(
			{ key: SERVERS_CONFIG_KEY },
			{ $set: { welcomeBoost: rules } },
			{ upsert: true }
		);
	}
	const joins = await ServerConnectModel.aggregate<{ _id: string; at: Date }>([
		{
			$match: {
				createdAt: {
					$gte: new Date(launch.getTime() - WINDOW_DAYS * DAY_MS),
					$lte: launch,
				},
			},
		},
		{ $group: { _id: "$steamId", at: { $min: "$createdAt" } } },
		{ $sort: { _id: 1 } },
	]);
	const report: LaunchReport = {
		already: 0,
		joined: joins.length,
		launch,
		new: 0,
		noAccount: 0,
		played: 0,
		returning: 0,
		unknown: 0,
		written: 0,
	};
	for (const join of joins) {
		// biome-ignore lint/performance/noAwaitInLoops: one player at a time is kind to the database
		await launchPlayer(join, { launch, report, rules, write });
	}
	return report;
}

async function launchPlayer(
	join: { _id: string; at: Date },
	run: {
		launch: Date;
		report: LaunchReport;
		rules: Awaited<ReturnType<typeof welcomeBoostRules>>;
		write: boolean;
	}
): Promise<void> {
	const { launch, report, rules, write } = run;
	const steamId = join._id;
	const profile = await ProfileModel.findOne(
		{ steamId },
		{ lastPlayedAt: 1, legacyId: 1, "settings.timezone": 1, userId: 1 }
	).lean<{
		lastPlayedAt?: Date | null;
		legacyId?: unknown;
		settings?: { timezone?: string | null } | null;
		userId: BoostPlayer["userId"];
	}>();
	if (!profile) {
		report.noAccount += 1;
		return;
	}
	if (await WelcomeBoostModel.exists({ steamId })) {
		report.already += 1;
		return;
	}
	const history = await playHistory(
		{
			lastPlayedAt: profile.lastPlayedAt,
			legacyId: profile.legacyId,
			steamId,
			userId: profile.userId,
		},
		{ before: join.at }
	);
	const kind = welcomeBoostKind({
		at: join.at,
		breakDays: rules.breakDays,
		given: null,
		history,
	});
	if (!kind) {
		report.played += 1;
		return;
	}
	report[kind] += 1;
	if (kind === "returning" && !history.last) {
		report.unknown += 1;
	}
	if (!write) {
		return;
	}
	const written = await withTransaction(async (session) => {
		if (await WelcomeBoostModel.exists({ steamId }).session(session)) {
			return false;
		}
		await giveWelcomeBoost(
			{ steamId, timezone: profile.settings?.timezone, userId: profile.userId },
			{
				fromLaunch: true,
				kind,
				lastPlayedAt: history.last,
				rules,
				startsAt: launch,
			},
			session
		);
		return true;
	}).catch((error: unknown) => {
		// A second run at the same moment was first.
		if (isDuplicateKeyError(error)) {
			return false;
		}
		throw error;
	});
	report.written += written ? 1 : 0;
}
