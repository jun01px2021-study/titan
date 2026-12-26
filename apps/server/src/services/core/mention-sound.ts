// The sound of a mention on titan.tf (#2013): the newest notice that somebody
// mentioned the viewer, and the sound they hear for it. The site asks when a
// notification arrives while it is open (apps/web lib/audio/mention-sound.ts).
//
// A mention by a player they blocked or muted makes no notice, so no sound.
// Mentions in the game itself make no notice here either: the game server
// plays those (titan-chat/mentions.sp).
import {
	freeMentionSound,
	MENTION_SOUND_FUNCTION_FORMAT,
} from "@hype/contracts/mention-sounds";
import { NotificationModel } from "@hype/db";

import type { GameProfile } from "../game/core/types";
import { loadLoadoutSection } from "../game/items/loadout-section";
import { getFlags } from "./flags";
import { gameOf, loadSettings } from "./settings-read";

const MENTION_NOTICES = [
	"forum.mention",
	"social.group_mention",
	"social.mention",
];

/** An older mention makes no sound: the site was closed, or had no connection. */
export const MENTION_NEW_MS = 15_000;

/** The name of the file a player hears: their item's, else their free sound's. */
async function fileOf(
	profile: Awaited<ReturnType<typeof loadSettings>>,
	choice: number
): Promise<string> {
	const [{ slots }, flags] = await Promise.all([
		loadLoadoutSection({
			// The same stored profile, under the type the game sections read it with.
			profile: profile as unknown as GameProfile,
			userId: profile.userId,
		}),
		getFlags(),
	]);
	const worn = slots.mentionsound?.function ?? "";
	return MENTION_SOUND_FUNCTION_FORMAT.test(worn)
		? worn
		: freeMentionSound(choice, flags).slug;
}

/**
 * The viewer's newest mention when it is new, and what they hear for it:
 * `sound` is null when they switched mention sounds off.
 */
export async function newMentionSound(userId: string, now = Date.now()) {
	const mention = await NotificationModel.findOne(
		{
			createdAt: { $gt: new Date(now - MENTION_NEW_MS) },
			recipientId: userId,
			type: { $in: MENTION_NOTICES },
		},
		{ _id: 1 }
	)
		.sort({ createdAt: -1 })
		.lean();
	if (!mention) {
		return { mention: null, sound: null };
	}
	const profile = await loadSettings(userId);
	const game = gameOf(profile);
	return {
		mention: String(mention._id),
		sound: game.mentionSounds
			? {
					file: await fileOf(profile, game.mentionSound),
					volume: game.mentionSoundVolume,
				}
			: null,
	};
}
