// The players a private, guild or group message mentions (#249, #1964), found
// as in chat but only by what the writer picked from the @ list, the names of
// the players in the conversation, and handles typed in full. Nobody hears
// about it here: a notice to a player outside would tell them about a
// conversation that is not theirs (a group rings its members only,
// ../groups/bells.ts).
import { type mongoose, ProfileModel } from "@hype/db";

import { logEvent } from "../../../lib/request-log";
import { pickedPeople } from "../../chat/mention-people";
import {
	findMentions,
	handleGroup,
	type StoredMention,
} from "../../chat/mentions";
import { lookupMentions } from "../../core/mention-links";

/**
 * The mentions of players among `steamIds`, of those the writer picked, and of
 * handles typed in full. Undefined: the text has no "@", nothing is stored.
 */
export async function mentionsAmong(
	text: string,
	steamIds: readonly string[],
	picked: readonly string[]
): Promise<StoredMention[] | undefined> {
	if (!text.includes("@")) {
		return undefined;
	}
	try {
		const [near, chosen, directory] = await Promise.all([
			pickedPeople(steamIds),
			pickedPeople(picked),
			lookupMentions([text]),
		]);
		return findMentions(text, [
			{ exact: true, people: chosen },
			{ people: near },
			handleGroup(directory),
		]);
	} catch (error) {
		// The message matters more than its links: it is stored without them.
		logEvent("warn", { action: "social.message_mentions_failed" }, error);
		return undefined;
	}
}

/** The mentions of a private message: by the other player's names. */
export async function messageMentions(
	text: string,
	recipientId: mongoose.Types.ObjectId,
	picked: readonly string[]
): Promise<StoredMention[] | undefined> {
	if (!text.includes("@")) {
		return undefined;
	}
	const partner = await ProfileModel.findOne(
		{ userId: recipientId },
		{ steamId: 1 }
	).lean<{ steamId: string }>();
	return await mentionsAmong(text, partner ? [partner.steamId] : [], picked);
}
