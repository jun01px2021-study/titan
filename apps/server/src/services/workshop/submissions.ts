// Workshop submissions — writes (legacy external/events/src/html/workshop*.php):
// edit + changelog, rating, moderation. A new one is made in
// ./submission-create, its fields are in ./submission-fields. Reads live in
// ./submission-queries, pure rules in ./submission-rules.
import { WORKSHOP_MISSION_ERROR_CODES } from "@hype/contracts/workshop";
import {
	type ReviewResult,
	WorkshopChangelogModel,
	WorkshopImageModel,
	WorkshopStatModel,
	WorkshopSubmissionModel,
} from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";

import { shareThings, withdrawThing } from "../social/moment-events-site";
import {
	type Actor,
	type ClientSession,
	forbiddenError,
	isModerator,
	notifyUser,
	type ObjectId,
	toObjectId,
	WorkshopError,
} from "./common";
import { planEditedDesign, saveDesign, withDesign } from "./designer";
import { missionEdit, missionOf } from "./mission-rules";
import { requestRemoval } from "./publish/request";
import {
	fieldsOf,
	insertParts,
	pickAMissionError,
	type SubmissionInput,
} from "./submission-fields";
import { canEditSubmission, findVisibleSubmission } from "./submission-queries";
import { ratingSummary } from "./submission-rules";
import {
	grantWorkshopTickets,
	reverseWorkshopTickets,
} from "./submission-tickets";
import { setSubmissionVote } from "./submission-votes";

/**
 * PATCH /submissions/:id — owner or moderator. Replaces fields, screenshots
 * and stats, and appends a changelog entry (legacy linked to a missing
 * /workshop/edit page; changelogs were only ever "Submission Created"). Of a
 * mission only title, description, pictures and tags change here.
 */
export async function updateSubmission(
	actor: Actor,
	id: string,
	input: SubmissionInput,
	changelog: { description: string; title: string }
) {
	const doc = await findVisibleSubmission(id, actor);
	if (!canEditSubmission(doc, actor)) {
		throw forbiddenError();
	}
	const mission = doc.type === "Mission";
	if (input.type === "Mission" && !mission) {
		throw pickAMissionError();
	}
	// A designed item keeps its design: the form edits everything around it.
	const design = mission ? null : await planEditedDesign(doc._id, input);
	await withTransaction(async (session) => {
		await WorkshopSubmissionModel.updateOne(
			{ _id: doc._id },
			{
				$set: mission
					? missionEdit(input)
					: withDesign(fieldsOf(input), design),
			},
			{ session }
		);
		await saveDesign(session, actor, doc._id, design);
		await WorkshopImageModel.deleteMany({ workshopId: doc._id }, { session });
		await WorkshopStatModel.deleteMany({ workshopId: doc._id }, { session });
		await insertParts(session, doc._id, input);
		await WorkshopChangelogModel.create(
			[
				{
					description: changelog.description,
					steamId: actor.steamId ?? undefined,
					title: changelog.title,
					userId: toObjectId(actor.id),
					workshopId: doc._id,
				},
			],
			{ session }
		);
	});
	return { id: String(doc._id) };
}

/**
 * POST /submissions/:id/rating — deprecated alias of the vote
 * (PUT /submissions/:id/vote, ./submission-votes): yes = upvote, no = downvote.
 */
export async function rateSubmission(actor: Actor, id: string, yes: boolean) {
	const vote = await setSubmissionVote(actor, id, yes ? 1 : -1);
	return ratingSummary(vote.upvotes, vote.downvotes);
}

/** An item that is no longer accepted leaves the activity feed (#755). */
const withdrawPost = (
	doc: { _id: unknown; userId: ObjectId },
	session: ClientSession
) => withdrawThing("workshop_accepted", doc.userId, String(doc._id), session);

export async function closeSubmission(
	actor: Actor,
	id: string,
	reason: string
) {
	const doc = await findVisibleSubmission(id, actor);
	const mod = isModerator(actor.role);
	const owner = String(doc.userId) === actor.id;
	if (!(mod || (owner && doc.result !== "accepted"))) {
		throw forbiddenError();
	}
	const result: ReviewResult = mod ? "closed_mod" : "closed";
	await withTransaction(async (session) => {
		await WorkshopSubmissionModel.updateOne(
			{ _id: doc._id },
			{ $set: { remarks: reason, result } },
			{ session }
		);
		if (mod) {
			await reverseWorkshopTickets(actor, doc, reason, session);
			await requestRemoval(session, doc._id);
			await withdrawPost(doc, session);
		}
	});
	if (mod) {
		await notifyUser(doc.userId, {
			message: `${workshopLabel(doc)} has been closed by a moderator. (Reason: ${reason})`,
			payload: { href: `/workshop/${doc._id}`, workshopId: String(doc._id) },
			title: "Workshop Submission Closed",
			type: "workshop.closed",
		});
	}
	return { result };
}

/**
 * How notification copy names a submission: its title, plus the legacy
 * number for imported ones — never the 24-character ObjectId.
 */
export function workshopLabel(doc: {
	legacyId?: number | string | null;
	title: string;
}): string {
	return doc.legacyId === null || doc.legacyId === undefined
		? `Your workshop submission "${doc.title}"`
		: `Workshop #${doc.legacyId} "${doc.title}"`;
}

/**
 * `session`: join the caller's transaction (the staff Item Editor accepts a
 * submission together with the item it creates: both or neither).
 */
export async function acceptSubmission(
	actor: Actor,
	id: string,
	session?: ClientSession
) {
	if (!isModerator(actor.role)) {
		throw forbiddenError();
	}
	const doc = await findVisibleSubmission(id, actor);
	if (missionOf(doc)) {
		throw new WorkshopError(
			409,
			WORKSHOP_MISSION_ERROR_CODES.reviewMission,
			"Accept this mission with its review buttons, so it goes into mission pools"
		);
	}
	const run = async (tx: ClientSession) => {
		await WorkshopSubmissionModel.updateOne(
			{ _id: doc._id },
			{ $set: { result: "accepted" } },
			{ session: tx }
		);
		const tickets = await grantWorkshopTickets(actor, doc, tx);
		const about = { id: String(doc._id), name: doc.title };
		await shareThings("workshop_accepted", doc.userId, [about], {
			session: tx,
		});
		const earned =
			tickets > 0
				? ` You earned ${tickets} ${tickets === 1 ? "ticket" : "tickets"}.`
				: "";
		await notifyUser(
			doc.userId,
			{
				message: `${workshopLabel(doc)} has been accepted into the game. Thank you for contributing to the community!${earned}`,
				payload: { href: `/workshop/${doc._id}`, workshopId: String(doc._id) },
				title: "Workshop Submission Accepted",
				type: "workshop.accepted",
			},
			tx
		);
		return { result: "accepted" as const, tickets };
	};
	return session ? await run(session) : await withTransaction(run);
}

/** DELETE /submissions/:id — moderators only (soft delete). */
export async function deleteSubmission(
	actor: Actor,
	id: string,
	reason: string
) {
	if (!isModerator(actor.role)) {
		throw forbiddenError();
	}
	const doc = await findVisibleSubmission(id, actor);
	await withTransaction(async (session) => {
		await WorkshopSubmissionModel.updateOne(
			{ _id: doc._id },
			{ $set: { deleted: true, remarks: reason } },
			{ session }
		);
		await reverseWorkshopTickets(actor, doc, reason, session);
		await requestRemoval(session, doc._id);
		await withdrawPost(doc, session);
	});
	return { ok: true };
}
