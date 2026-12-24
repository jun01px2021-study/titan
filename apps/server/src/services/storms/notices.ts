// "A Storm is coming" (#1973), 10 minutes before each one: a notification for
// players who asked for it, and one message without a ping in the events
// channel of Discord. The game servers write their own chat lines.
import {
	STORM_LABEL,
	STORM_NOTICE_MINUTES,
} from "@hype/contracts/overcharge-storm";
import { NetworkStormModel, NotificationModel, ProfileModel } from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";

import { cardMessage } from "../discord-feeds/card";
import { postToFeed } from "../discord-feeds/post";
import { MINUTE_MS } from "./plan";
import type { StormDoc } from "./storms";

export const STORM_NOTICE_TYPE = "event.storm_soon";

export interface StormNoticeStats {
	notified: number;
	storms: number;
}

const unix = (at: Date) => Math.floor(at.getTime() / 1000);

/** Discord shows both times in each reader's own time zone. */
export function stormCard(storm: Pick<StormDoc, "endsAt" | "startsAt">) {
	const minutes = Math.round(
		(storm.endsAt.getTime() - storm.startsAt.getTime()) / MINUTE_MS
	);
	const at = unix(storm.startsAt);
	return cardMessage({
		author: "On every Titan server",
		description: [
			`Starts <t:${at}:t> (<t:${at}:R>) and lasts ${minutes} minutes.`,
			"Overclocked, Australium and Cursed robots come far more often, and each one pays 1.5x XP.",
		].join("\n"),
		title: `${STORM_LABEL} is coming`,
		url: "/servers",
	});
}

/** Tells the players who asked, once per Storm: the claim commits with the notifications. */
async function notifyPlayers(storm: StormDoc, now: Date): Promise<number> {
	return await withTransaction(async (session) => {
		const claim = await NetworkStormModel.updateOne(
			{ cancelledAt: null, noticedAt: null, stormId: storm.stormId },
			{ $set: { noticedAt: now } },
			{ session }
		);
		if (claim.modifiedCount === 0) {
			return 0;
		}
		const wanted = await ProfileModel.find(
			{ "notificationPrefs.stormReminders": true },
			{ userId: 1 },
			{ session }
		).lean();
		if (wanted.length === 0) {
			return 0;
		}
		const minutes = Math.max(
			1,
			Math.round((storm.startsAt.getTime() - now.getTime()) / MINUTE_MS)
		);
		await NotificationModel.insertMany(
			wanted.map((profile) => ({
				category: "activity",
				message: `It starts in ${minutes} minute${minutes === 1 ? "" : "s"} on every Titan server.`,
				payload: { href: "/servers", stormId: storm.stormId },
				recipientId: profile.userId,
				title: `${STORM_LABEL} soon`,
				type: STORM_NOTICE_TYPE,
			})),
			{ session }
		);
		return wanted.length;
	});
}

/** Tells about every Storm that starts within the notice. Safe to run again. */
export async function runStormNotices(
	now: Date = new Date(),
	post: typeof postToFeed = postToFeed
): Promise<StormNoticeStats> {
	const soon = await NetworkStormModel.find({
		cancelledAt: null,
		startsAt: {
			$gt: now,
			$lte: new Date(now.getTime() + STORM_NOTICE_MINUTES * MINUTE_MS),
		},
	})
		.sort({ startsAt: 1 })
		.limit(5)
		.lean<StormDoc[]>();
	const stats: StormNoticeStats = { notified: 0, storms: soon.length };
	for (const storm of soon) {
		// biome-ignore lint/performance/noAwaitInLoops: one claim per Storm, and there is hardly ever more than one
		stats.notified += storm.noticedAt ? 0 : await notifyPlayers(storm, now);
		// The key makes it one message per Storm, however often this runs.
		await post("events", `storm:${storm.stormId}`, stormCard(storm), {
			staleAt: storm.endsAt,
		});
	}
	return stats;
}
