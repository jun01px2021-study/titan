// Staff review of a card designer application (#897): the application behind
// a "Card designer Application" ticket and the explicit "Accept as card
// designer" action. Accepting marks the application accepted, gives the
// applicant the Card Designer title (titles/grants.ts, the way the site hands
// out every title a role brings) and posts the brief as the staff reply on
// the ticket, which notifies them. The ticket stays open: the designer sends
// their art as a reply to it. Closing or rejecting the ticket sets nothing.
import {
	CARD_DESIGNER_POSITION,
	CARD_DESIGNER_TITLE_KEY,
	CARD_DESIGNER_TITLE_TEXT,
	type CardDesignerReview,
	cardDesignerBriefMarkdown,
} from "@hype/contracts/card-designers";
import { TITLE_TONE_HEX } from "@hype/contracts/titles-catalog";
import {
	type mongoose,
	StaffApplicationModel,
	SupportTicketModel,
	UserModel,
} from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";

import { ensureGrant, ensureTitleDefinition } from "../../titles/grants";
import { supportConflict, supportForbidden, supportNotFound } from "../errors";
import { type Actor, replyToTicket } from "../tickets";

type ClientSession = mongoose.ClientSession;

/** `TitleGrant.source` of the title an accepted application gives. */
export const CARD_DESIGNER_GRANT_SOURCE = "card-designer-application";

/** The Card Designer title item, made the first time one is accepted. */
export const CARD_DESIGNER_TITLE = {
	color: TITLE_TONE_HEX.gold,
	key: CARD_DESIGNER_TITLE_KEY,
	text: CARD_DESIGNER_TITLE_TEXT,
} as const;

interface ApplicationRow {
	_id: mongoose.Types.ObjectId;
	acceptedAt?: Date | null;
	acceptedBy?: mongoose.Types.ObjectId | null;
	position?: string | null;
	ticketId: mongoose.Types.ObjectId;
	userId: mongoose.Types.ObjectId;
}

async function applicationOfTicket(
	number: number,
	session?: ClientSession
): Promise<ApplicationRow> {
	const ticket = await SupportTicketModel.findOne({ number }, { _id: 1 })
		.session(session ?? null)
		.lean<{ _id: mongoose.Types.ObjectId }>();
	if (!ticket) {
		throw supportNotFound("This ticket does not exist.");
	}
	const row = await StaffApplicationModel.findOne({
		position: CARD_DESIGNER_POSITION,
		ticketId: ticket._id,
	})
		.session(session ?? null)
		.lean<ApplicationRow>();
	if (!row) {
		throw supportNotFound("This ticket has no card designer application.");
	}
	return row;
}

/** GET /api/support/admin/tickets/:number/card-designer */
export async function getCardDesignerReview(
	number: number
): Promise<CardDesignerReview> {
	const row = await applicationOfTicket(number);
	const byId = row.acceptedBy ? String(row.acceptedBy) : null;
	const by = byId
		? await UserModel.findById(byId, { name: 1 }).lean<{ name?: string }>()
		: null;
	return {
		acceptedAt: row.acceptedAt ? row.acceptedAt.toISOString() : null,
		acceptedBy: byId ? { id: byId, name: by?.name ?? "Unknown" } : null,
		id: String(row._id),
		status: row.acceptedAt ? "accepted" : "pending",
	};
}

const alreadyAccepted = () =>
	supportConflict(
		"ALREADY_ACCEPTED",
		"This card designer application is already accepted."
	);

/**
 * "Accept as card designer": mark the application accepted and give the
 * applicant the Card Designer title in one transaction, then post the brief
 * as the staff reply on the ticket (which tells the applicant).
 */
export async function acceptCardDesigner(
	number: number,
	actor: Actor
): Promise<CardDesignerReview> {
	await ensureTitleDefinition(CARD_DESIGNER_TITLE);
	const owner = await withTransaction(async (session) => {
		const row = await applicationOfTicket(number, session);
		if (row.acceptedAt) {
			throw alreadyAccepted();
		}
		if (String(row.userId) === actor.userId) {
			throw supportForbidden("You cannot accept your own application.");
		}
		const now = new Date();
		const done = await StaffApplicationModel.updateOne(
			{ _id: row._id, acceptedAt: null },
			{
				$set: {
					acceptedAt: now,
					acceptedBy: actor.userId,
					decidedAt: now,
					status: "accepted",
				},
			},
			{ session }
		);
		if (done.modifiedCount !== 1) {
			throw alreadyAccepted();
		}
		await ensureGrant({
			actorId: actor.userId,
			key: CARD_DESIGNER_TITLE_KEY,
			session,
			source: CARD_DESIGNER_GRANT_SOURCE,
			userId: row.userId,
		});
		return row.userId;
	});
	const user = await UserModel.findById(owner, { name: 1 }).lean<{
		name?: string;
	}>();
	await replyToTicket(
		number,
		actor,
		cardDesignerBriefMarkdown(user?.name ?? ""),
		{ asStaff: true }
	);
	return await getCardDesignerReview(number);
}
