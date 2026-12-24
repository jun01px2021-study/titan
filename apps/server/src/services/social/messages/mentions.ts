// The players a private message mentions (#249), found as in chat but only by
// what the writer picked from the @ list, the other player's names, and
// handles typed in full. Nobody hears about it: a notice to a third player
// would tell them about a conversation that is not theirs.
import { type mongoose, ProfileModel } from "@hype/db";

import { logEvent } from "../../../lib/request-log";
import { pickedPeople } from "../../chat/mention-people";
import {
	findMentions,
	handleGroup,
	type StoredMention,
} from "../../chat/mentions";
import { lookupMentions } from "../../core/mention-links";

/** Undefined: the text has no "@", nothing is stored. */
export async function messageMentions(
	text: string,
	recipientId: mongoose.Types.ObjectId,
	picked: readonly string[]
): Promise<StoredMention[] | undefined> {
	if (!text.includes("@")) {
		return undefined;
	}
	try {
		const [partner, chosen, directory] = await Promise.all([
			ProfileModel.findOne({ userId: recipientId }, { steamId: 1 }).lean<{
				steamId: string;
			}>(),
			pickedPeople(picked),
			lookupMentions([text]),
		]);
		return findMentions(text, [
			{ exact: true, people: chosen },
			{ people: await pickedPeople(partner ? [partner.steamId] : []) },
			handleGroup(directory),
		]);
	} catch (error) {
		// The message matters more than its links: it is stored without them.
		logEvent("warn", { action: "social.message_mentions_failed" }, error);
		return undefined;
	}
}
