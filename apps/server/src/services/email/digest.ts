// Daily digest email (opt-in, Settings → General → Email). Run by the
// email-digest job every 15 minutes: a player who turned the digest on gets,
// from 08:00 in their own time zone (UTC when none is saved), one mail with
// the notifications they have not read from the last day, one section per
// notification category whose email switch is on. Nothing unread, no mail.
// A run that misses 08:00 (a deploy, an outage) catches up until noon local.
// One mail per player and local day (idempotency key
// `daily-digest:<userId>:<yyyy-mm-dd>`).
import { EMAIL_TOPICS, type EmailTopic } from "@hype/contracts/email-prefs";
import {
	EmailAddressModel,
	EmailOutboxModel,
	NotificationModel,
	ProfileModel,
} from "@hype/db";

import { localDate } from "../core/birthday";
import { localHour } from "./birthdays";
import { emailSendConfig } from "./config";
import { enqueueEmail } from "./outbox";
import { emailTargetOn } from "./prefs";
import {
	type DailyDigestData,
	DIGEST_ITEMS_PER_SECTION,
} from "./templates/digest";

/** Local hour the digest goes out, and the hour catch-up stops. */
export const DIGEST_SEND_HOUR = 8;
const DIGEST_LAST_HOUR = 12;
/** How far back a digest looks. */
const DIGEST_WINDOW_MS = 24 * 60 * 60_000;
/** Unread rows read per player at most (the counts stop there too). */
const ROWS_MAX = 500;
const ITEM_TEXT_MAX = 200;
const WHITESPACE = /\s+/g;

export interface DigestRunStats {
	/** Players with the digest on whose local morning it is. */
	due: number;
	/** Mails written to the outbox this run. */
	queued: number;
	/** Due, but already sent today, nothing unread or no confirmed address. */
	skipped: number;
}

export interface DigestRunOptions {
	enqueue?: typeof enqueueEmail;
	now?: Date;
	signal?: AbortSignal;
}

interface Subscriber {
	optIn?: string[];
	optOut?: string[];
	userId: { toString: () => string };
}

const pad = (n: number) => String(n).padStart(2, "0");

/** The digest for one player, or null when nothing is unread. */
export async function digestData(
	userId: string,
	topics: readonly EmailTopic[],
	now: Date
): Promise<DailyDigestData | null> {
	if (topics.length === 0) {
		return null;
	}
	const rows = await NotificationModel.find({
		category: { $in: [...topics] },
		createdAt: { $gt: new Date(now.getTime() - DIGEST_WINDOW_MS) },
		read: false,
		recipientId: userId,
	})
		.select({ category: 1, message: 1, title: 1 })
		.sort({ createdAt: -1 })
		.limit(ROWS_MAX)
		.lean<{ category?: string; message?: string; title?: string }[]>();
	const sections: DailyDigestData["sections"] = [];
	for (const category of EMAIL_TOPICS) {
		const mine = rows.filter((r) => r.category === category);
		const items = mine
			// The message says who and what; the title is the kind ("New Reply").
			.map((r) =>
				(r.message?.trim() || r.title?.trim() || "")
					.replace(WHITESPACE, " ")
					.slice(0, ITEM_TEXT_MAX)
			)
			.filter(Boolean)
			.slice(0, DIGEST_ITEMS_PER_SECTION);
		if (items.length > 0) {
			sections.push({ category, count: mine.length, items });
		}
	}
	return sections.length > 0 ? { sections } : null;
}

/** Queue the daily digests that are due. */
export async function sendDailyDigests(
	options: DigestRunOptions = {}
): Promise<DigestRunStats> {
	const now = options.now ?? new Date();
	const enqueue = options.enqueue ?? enqueueEmail;
	const stats: DigestRunStats = { due: 0, queued: 0, skipped: 0 };
	if (!emailSendConfig()) {
		return stats;
	}
	const subscribers = await EmailAddressModel.find({
		optIn: "digest",
		verifiedAt: { $ne: null },
	})
		.select({ optIn: 1, optOut: 1, userId: 1 })
		.sort({ _id: 1 })
		.lean<Subscriber[]>();
	if (subscribers.length === 0) {
		return stats;
	}
	const profiles = await ProfileModel.find({
		userId: { $in: subscribers.map((s) => String(s.userId)) },
	})
		.select({ "settings.timezone": 1, userId: 1 })
		.lean<
			{
				settings?: { timezone?: string | null } | null;
				userId?: { toString: () => string };
			}[]
		>();
	const zones = new Map(
		profiles.map((p) => [String(p.userId), p.settings?.timezone ?? ""])
	);
	for (const row of subscribers) {
		if (options.signal?.aborted) {
			break;
		}
		const userId = String(row.userId);
		const timezone = zones.get(userId) ?? "";
		const hour = localHour(now, timezone);
		if (hour < DIGEST_SEND_HOUR || hour >= DIGEST_LAST_HOUR) {
			continue;
		}
		stats.due += 1;
		// biome-ignore lint/performance/noAwaitInLoops: one player at a time keeps the job light and lets the abort signal stop it between players
		const sent = await sendOne(row, userId, timezone, now, enqueue);
		stats[sent ? "queued" : "skipped"] += 1;
	}
	return stats;
}

async function sendOne(
	row: Subscriber,
	userId: string,
	timezone: string,
	now: Date,
	enqueue: typeof enqueueEmail
): Promise<boolean> {
	const { day, month, year } = localDate(now, timezone);
	const idempotencyKey = `daily-digest:${userId}:${year}-${pad(month)}-${pad(day)}`;
	if (await EmailOutboxModel.exists({ idempotencyKey })) {
		return false;
	}
	const topics = EMAIL_TOPICS.filter((t) => emailTargetOn(row, t));
	const data = await digestData(userId, topics, now);
	if (!data) {
		return false;
	}
	const result = await enqueue({
		data: { ...data },
		idempotencyKey,
		kind: "daily-digest",
		userId,
	});
	return result.status === "queued";
}
