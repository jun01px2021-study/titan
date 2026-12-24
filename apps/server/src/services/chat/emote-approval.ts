// Emote approval (titantf/titan#529): a player's new emote waits until staff
// approve it. Nobody can use it before that, and only its creator and staff
// see it. A rejected emote is deleted, which frees its name and its slot; the
// staff log keeps what it was, and the notification tells the creator why.
import { EMOTE_WAITING, EmoteModel, type mongoose } from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";

import { logStaffAction, type StaffActor } from "../admin/logs";
import { invalidateEmoteCache } from "../core/format";
import { notifyUser } from "../workshop/common";
import { ObjectId } from "./db";
import { ChatError } from "./errors";

interface WaitingEmote {
	creatorId?: ObjectId;
	image: string;
	name: string;
	steamId: string;
}

/** Emotes that wait for staff (the staff console's count). */
export const countWaitingEmotes = async (): Promise<number> =>
	await EmoteModel.countDocuments(EMOTE_WAITING);

/** Other staff decided on it, or its creator deleted it. */
const decidedMeanwhile = () =>
	new ChatError(
		409,
		"EMOTE_DECIDED",
		"This emote does not wait for approval any more."
	);

async function tellCreator(
	emote: WaitingEmote,
	notification: { message: string; title: string; type: string },
	session: mongoose.ClientSession
): Promise<void> {
	if (emote.creatorId) {
		await notifyUser(
			emote.creatorId,
			{ ...notification, payload: { href: "/emotes" } },
			session
		);
	}
}

/** From now on everybody can use it. */
export async function approveEmote(
	staff: StaffActor,
	emoteId: string
): Promise<void> {
	await withTransaction(async (session) => {
		const emote = await EmoteModel.findOneAndUpdate(
			{ ...EMOTE_WAITING, _id: new ObjectId(emoteId) },
			{ $set: { status: "approved" } },
			{ session }
		).lean<WaitingEmote>();
		if (!emote) {
			throw decidedMeanwhile();
		}
		await logStaffAction(
			staff,
			`approved the emote :${emote.name}: of ${emote.steamId}`,
			{ session }
		);
		await tellCreator(
			emote,
			{
				message: `Everybody can now use :${emote.name}: in chat, posts and the forum.`,
				title: "Your emote is approved",
				type: "emote.approved",
			},
			session
		);
	});
	invalidateEmoteCache();
}

/** Deletes it and tells the creator why. */
export async function rejectEmote(
	staff: StaffActor,
	emoteId: string,
	reason: string
): Promise<void> {
	await withTransaction(async (session) => {
		const emote = await EmoteModel.findOneAndDelete(
			{ ...EMOTE_WAITING, _id: new ObjectId(emoteId) },
			{ session }
		).lean<WaitingEmote>();
		if (!emote) {
			throw decidedMeanwhile();
		}
		await logStaffAction(
			staff,
			`rejected the emote :${emote.name}: (${emote.image}) of ${emote.steamId} (reason: ${reason})`,
			{ session }
		);
		await tellCreator(
			emote,
			{
				message: `:${emote.name}: was not approved. (Reason: ${reason})`,
				title: "Your emote was rejected",
				type: "emote.rejected",
			},
			session
		);
	});
}
