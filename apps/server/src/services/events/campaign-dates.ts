// When the campaign of an event is open (#1495): its pack has the dates of the
// event and moves with it. An event that is cancelled or put back in review
// closes it. ./campaign.ts makes the pack.
import { ChallengeSetModel, EventModel, UserChallengeModel } from "@hype/db";

import { VISIBLE } from "./access";
import { DAY_MS, type EventTimes, effectiveEnd } from "./schedule";
import type { ObjectIdT, Session } from "./types";

export interface PackWindow {
	expiresAt: Date;
	unlockAt: Date;
}

/**
 * When the campaign is open: the date of the event that started last, or the
 * first one to come. null when no date is public (cancelled or in review).
 */
export function packWindow(
	dates: readonly EventTimes[],
	now: Date
): PackWindow | null {
	const byStart = [...dates].sort(
		(a, b) => a.startAt.getTime() - b.startAt.getTime()
	);
	const date =
		byStart.findLast((d) => d.startAt.getTime() <= now.getTime()) ?? byStart[0];
	return date
		? { expiresAt: effectiveEnd(date), unlockAt: date.startAt }
		: null;
}

/**
 * Put the campaign of an event on the event's dates. Call it in the
 * transaction of every change to those dates; the `challenges-auto-start`
 * job calls it when a date starts. Writes nothing when the dates are right.
 * Never switches a pack back on that staff switched off.
 */
export async function syncEventPack(
	rootId: ObjectIdT,
	{ now = new Date(), session }: { now?: Date; session?: Session } = {}
): Promise<boolean> {
	const opts = session ? { session } : {};
	const root = await EventModel.findById(
		rootId,
		{ challengeSetId: 1 },
		opts
	).lean<{ challengeSetId?: ObjectIdT | null }>();
	const pack = root?.challengeSetId
		? await ChallengeSetModel.findOne(
				{ _id: root.challengeSetId, eventId: rootId },
				{ expiresAt: 1, unlockAt: 1 },
				opts
			).lean<{
				_id: ObjectIdT;
				expiresAt?: Date | null;
				unlockAt?: Date | null;
			}>()
		: null;
	if (!pack) {
		return false;
	}
	const dates = await EventModel.find(
		{ $or: [{ _id: rootId }, { parentId: rootId }], ...VISIBLE },
		{ endAt: 1, startAt: 1 },
		opts
	).lean<EventTimes[]>();
	const window = packWindow(dates, now) ?? {
		// No public date: closed from now, or since it ended.
		expiresAt: pack.expiresAt && pack.expiresAt <= now ? pack.expiresAt : now,
		unlockAt: pack.unlockAt ?? now,
	};
	if (
		pack.expiresAt?.getTime() === window.expiresAt.getTime() &&
		pack.unlockAt?.getTime() === window.unlockAt.getTime()
	) {
		return false;
	}
	await ChallengeSetModel.updateOne({ _id: pack._id }, { $set: window }, opts);
	await refreshPlayers(pack._id, now, session);
	return true;
}

/** The game reads a player's contracts again when one of their rows changes. */
export async function refreshPlayers(
	setId: ObjectIdT,
	now: Date,
	session?: Session
) {
	await UserChallengeModel.updateMany(
		{ setId, status: "active" },
		{ $set: { updatedAt: now } },
		session ? { session } : {}
	);
}

/**
 * Campaigns whose event started a new date in the last day, or that are still
 * open (an event changed by other code than the event form): put them on
 * their event's dates. Part of the `challenges-auto-start` job, every minute.
 */
export async function syncRunningCampaigns(now = new Date()): Promise<number> {
	const [started, open] = await Promise.all([
		EventModel.find(
			{
				...VISIBLE,
				challengeSetId: { $type: "objectId" },
				startAt: { $gt: new Date(now.getTime() - DAY_MS), $lte: now },
			},
			{ parentId: 1 }
		).lean<{ _id: ObjectIdT; parentId?: ObjectIdT | null }[]>(),
		ChallengeSetModel.find(
			{ eventId: { $type: "objectId" }, expiresAt: { $gt: now } },
			{ eventId: 1 }
		).lean<{ eventId: ObjectIdT }[]>(),
	]);
	const roots = new Map(
		[
			...started.map((e) => e.parentId ?? e._id),
			...open.map((p) => p.eventId),
		].map((id) => [String(id), id])
	);
	let moved = 0;
	for (const rootId of roots.values()) {
		// biome-ignore lint/performance/noAwaitInLoops: a few events, two small reads each
		if (await syncEventPack(rootId, { now })) {
			moved += 1;
		}
	}
	return moved;
}
