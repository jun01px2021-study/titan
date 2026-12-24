// Who may write to whom (#249). Asked on every send, and by the conversation
// page to say beforehand why the box is closed. There is no exception for an
// answer: "Nobody" means nobody, also in a conversation that exists.
import type {
	PrivateMessageAudience,
	PrivateMessageStop,
} from "@hype/contracts/private-messages";
import { type mongoose, ProfileModel } from "@hype/db";

import { blockedError, blockersAmong } from "../block-checks";
import { SocialError } from "../errors";
import { areFriends } from "../friends";

type ObjectId = mongoose.Types.ObjectId;

/** Both directions of a conversation share this key. */
export const pairOf = (a: ObjectId, b: ObjectId): string =>
	[String(a), String(b)].sort().join(":");

/** The stored choice; unset and unknown values are the default. */
export const messageAudienceOf = (value: unknown): PrivateMessageAudience =>
	value === "friends" || value === "nobody" ? value : "everyone";

/** What `recipientId`'s own setting says about this sender. */
export async function settingStop(
	senderId: ObjectId,
	recipientId: ObjectId
): Promise<"friends_only" | "nobody" | null> {
	const profile = await ProfileModel.findOne(
		{ userId: recipientId },
		{ "settings.privateMessages": 1 }
	).lean<{ settings?: { privateMessages?: string } }>();
	const audience = messageAudienceOf(profile?.settings?.privateMessages);
	if (audience === "everyone") {
		return null;
	}
	if (audience === "nobody") {
		return "nobody";
	}
	return (await areFriends(senderId, recipientId)) ? null : "friends_only";
}

/** Why `senderId` cannot write to `recipientId` now, or null when they can. */
export async function messageStop(
	senderId: ObjectId,
	recipientId: ObjectId
): Promise<PrivateMessageStop | null> {
	const [blocking, blocked] = await Promise.all([
		blockersAmong(recipientId, [senderId]),
		blockersAmong(senderId, [recipientId]),
	]);
	// Their own block first: it is the one they can undo.
	if (blocking.size > 0) {
		return "blocking";
	}
	if (blocked.size > 0) {
		return "blocked";
	}
	return await settingStop(senderId, recipientId);
}

/** The refusal a send answers with. */
export function stopError(stop: PrivateMessageStop): SocialError {
	switch (stop) {
		case "friends_only":
			return new SocialError(
				403,
				"MESSAGES_FRIENDS_ONLY",
				"This player only takes private messages from friends."
			);
		case "nobody":
			return new SocialError(
				403,
				"MESSAGES_OFF",
				"This player does not take private messages."
			);
		case "blocking":
			return new SocialError(
				403,
				"BLOCKED",
				"You blocked this player. Unblock them to send a message."
			);
		default:
			return blockedError();
	}
}
