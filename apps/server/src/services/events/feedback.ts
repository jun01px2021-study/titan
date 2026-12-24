// Feedback on an event that has ended (#389): players who answered Going or
// Maybe, or finished a contract of the event while it ran, leave one rating
// with an optional comment and can change it for some days. The hosts and
// staff read the summary. Staff can remove a comment; the rating stays.
import type {
	EventFeedbackAnswer,
	EventFeedbackSummary,
	EventFeedbackView,
} from "@hype/contracts/event-feedback";
import {
	EVENT_FEEDBACK_DAYS,
	EVENT_RATING_MAX,
} from "@hype/contracts/event-feedback-limits";
import {
	EventFeedbackModel,
	EventRegistrationModel,
	mongoose,
	UserChallengeModel,
} from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";

import { logStaffAction } from "../admin/logs";
import {
	type Actor,
	EventError,
	type EventLean,
	isCoHost,
	isHost,
	isStaff,
	mustLoad,
	profilesFor,
} from "./access";
import { staffActor } from "./moderation";
import { DAY_MS, effectiveEnd } from "./schedule";
import type { ObjectIdT } from "./types";

const { ObjectId } = mongoose.Types;

/** Comments in the summary, newest first. */
const COMMENTS_SHOWN = 100;

const hosts = (actor: Actor | null, event: EventLean) =>
	isHost(actor, event) || isCoHost(actor, event);

/** Until when players can rate the event, or null when they cannot now. */
export function feedbackUntil(
	event: Pick<EventLean, "deleted" | "endAt" | "pending" | "startAt">,
	now = new Date()
): Date | null {
	if (event.deleted || event.pending) {
		return null;
	}
	const end = effectiveEnd(event);
	const until = new Date(end.getTime() + EVENT_FEEDBACK_DAYS * DAY_MS);
	return now >= end && now < until ? until : null;
}

/** Answered Going or Maybe before the end, or finished one of its contracts. */
async function tookPart(userId: ObjectIdT, event: EventLean): Promise<boolean> {
	const end = effectiveEnd(event);
	const answered = await EventRegistrationModel.exists({
		eventId: event._id,
		respondedAt: { $lte: end },
		response: { $in: ["yes", "maybe"] },
		userId,
	});
	if (answered) {
		return true;
	}
	if (!event.challengeSetId) {
		return false;
	}
	const finished = await UserChallengeModel.exists({
		completedAt: { $gte: event.startAt, $lte: end },
		setId: event.challengeSetId,
		status: "completed",
		userId,
	});
	return finished !== null;
}

async function answerOf(
	userId: ObjectIdT,
	eventId: ObjectIdT
): Promise<EventFeedbackAnswer | null> {
	const row = await EventFeedbackModel.findOne({ eventId, userId }).lean();
	if (!row) {
		return null;
	}
	return {
		comment: row.removedAt ? "" : row.comment,
		commentRemoved: !!row.removedAt,
		rating: row.rating,
	};
}

async function summaryOf(
	event: EventLean,
	canRemove: boolean
): Promise<EventFeedbackSummary> {
	const eventId = event._id;
	const shown = { comment: { $ne: "" }, eventId, removedAt: null };
	const [groups, rows, commentCount] = await Promise.all([
		EventFeedbackModel.aggregate<{ _id: number; n: number }>([
			{ $match: { eventId } },
			{ $group: { _id: "$rating", n: { $sum: 1 } } },
		]),
		EventFeedbackModel.find(shown)
			.sort({ createdAt: -1, _id: -1 })
			.limit(COMMENTS_SHOWN)
			.lean(),
		EventFeedbackModel.countDocuments(shown),
	]);
	const byRating = new Map(groups.map((g) => [g._id, g.n]));
	const spread = Array.from(
		{ length: EVENT_RATING_MAX },
		(_, i) => byRating.get(i + 1) ?? 0
	);
	const count = spread.reduce((sum, n) => sum + n, 0);
	const stars = spread.reduce((sum, n, i) => sum + n * (i + 1), 0);
	const profiles = await profilesFor(rows.map((r) => r.userId));
	return {
		average: count > 0 ? stars / count : 0,
		canRemove,
		commentCount,
		comments: rows.map((r) => {
			const author = profiles.get(String(r.userId));
			return {
				author: author ? { name: author.name, steamId: author.steamId } : null,
				comment: r.comment,
				createdAt: r.createdAt.toISOString(),
				id: String(r._id),
				rating: r.rating,
			};
		}),
		count,
		spread,
	};
}

/** The viewer's own feedback, and the summary when they may read it. */
export async function eventFeedback(
	actor: Actor | null,
	event: EventLean,
	now = new Date()
): Promise<EventFeedbackView> {
	const until = feedbackUntil(event, now);
	const view = { until: until?.toISOString() ?? null };
	if (!actor) {
		return { ...view, canRate: false, mine: null, summary: null };
	}
	const userId = new ObjectId(actor.userId);
	const host = hosts(actor, event);
	const staff = isStaff(actor);
	const [mine, took, summary] = await Promise.all([
		answerOf(userId, event._id),
		until && !host ? tookPart(userId, event) : false,
		host || staff ? summaryOf(event, staff && !host) : null,
	]);
	return { ...view, canRate: took, mine, summary };
}

/** Rates an event that has ended, or changes the viewer's earlier rating. */
export async function rateEvent(
	actor: Actor,
	id: string,
	{ comment, rating }: { comment: string; rating: number },
	now = new Date()
): Promise<EventFeedbackView> {
	const event = await mustLoad(id);
	if (event.deleted || event.pending) {
		throw new EventError("INVALID_STATE", "This event is not public");
	}
	if (now < effectiveEnd(event)) {
		throw new EventError(
			"INVALID_STATE",
			"You can rate an event once it is over"
		);
	}
	if (!feedbackUntil(event, now)) {
		throw new EventError(
			"INVALID_STATE",
			`An event can be rated for ${EVENT_FEEDBACK_DAYS} days after its end`
		);
	}
	if (hosts(actor, event)) {
		throw new EventError("FORBIDDEN", "You cannot rate your own event");
	}
	const userId = new ObjectId(actor.userId);
	if (!(await tookPart(userId, event))) {
		throw new EventError(
			"FORBIDDEN",
			"Only players who said they would come, or played in it, can rate it"
		);
	}
	const mine = { eventId: event._id, userId };
	const write = async () => {
		// A comment staff removed stays removed: only the rating changes.
		const kept = await EventFeedbackModel.updateOne(
			{ ...mine, removedAt: { $ne: null } },
			{ $set: { rating } }
		);
		if (kept.matchedCount === 0) {
			await EventFeedbackModel.updateOne(
				{ ...mine, removedAt: null },
				{ $set: { comment, rating, steamId: actor.steamId ?? undefined } },
				{ upsert: true }
			);
		}
	};
	try {
		await write();
	} catch (error) {
		// Two first ratings at once, or staff removed the comment in between.
		if ((error as { code?: number }).code !== 11_000) {
			throw error;
		}
		await write();
	}
	return await eventFeedback(actor, event, now);
}

/** Staff take a player's comment off an event they do not host themselves. */
export async function removeFeedbackComment(
	actor: Actor,
	eventId: string,
	feedbackId: string,
	reason: string
): Promise<void> {
	if (!isStaff(actor)) {
		throw new EventError("FORBIDDEN");
	}
	await withTransaction(async (session) => {
		const event = await mustLoad(eventId, session);
		if (hosts(actor, event)) {
			throw new EventError(
				"FORBIDDEN",
				"Another staff member has to look at comments on your own event"
			);
		}
		const row = await EventFeedbackModel.findOneAndUpdate(
			{
				_id: feedbackId,
				comment: { $ne: "" },
				eventId: event._id,
				removedAt: null,
			},
			{
				$set: {
					removedAt: new Date(),
					removedById: new ObjectId(actor.userId),
					removeReason: reason,
				},
			},
			{ session }
		).lean<{ steamId?: string | null; userId: ObjectIdT }>();
		if (!row) {
			throw new EventError("NOT_FOUND", "Comment not found");
		}
		await logStaffAction(
			staffActor(actor),
			`removed the comment of "${row.steamId ?? String(row.userId)}" on event "${event.title}" (${String(event._id)}) reason: ${reason}`,
			{ session }
		);
	});
}
