// How far a player has read each chat channel, on any of their devices
// (titantf/titan#2155). The marks go out with the channel list and with an
// opened channel, so a browser asks nothing extra for them.
import type { ChatReadsBody } from "@hype/contracts/chat-reads";
import { ChatReadModel, GLOBAL_CHAT_CHANNEL } from "@hype/db";
import { isDuplicateKeyError } from "@hype/db/lib/errors";

import { ObjectId } from "./db";
import { chatServerDirectory, hasChatServerDirectory } from "./servers";

/** More channels than there are servers: a limit for the read only. */
const LISTED = 200;

/** Channel id to when the player last read it; all channels, or only one.
 * Nothing for a visitor who is signed out: their browser then sends none. */
export async function readsOf(
	userId: string | undefined,
	channel?: string
): Promise<Record<string, Date> | undefined> {
	if (!userId) {
		return;
	}
	const rows = await ChatReadModel.find({
		userId: new ObjectId(userId),
		...(channel ? { channel } : {}),
	})
		.sort({ readAt: -1 })
		.limit(LISTED)
		.lean();
	return Object.fromEntries(rows.map((row) => [row.channel, row.readAt]));
}

/** Channels that exist: nobody fills the table with made-up ones. */
async function isListed(): Promise<(channel: string) => boolean> {
	if (!hasChatServerDirectory()) {
		return () => true;
	}
	const servers = await chatServerDirectory().listServers();
	const ids = new Set([GLOBAL_CHAT_CHANNEL, ...servers.map((s) => s.ip)]);
	return (channel) => ids.has(channel);
}

/** The player has read these channels up to their times; never back in time. */
export async function saveReads(
	userId: string,
	reads: ChatReadsBody["reads"],
	now = new Date()
): Promise<void> {
	const listed = await isListed();
	const user = new ObjectId(userId);
	const writes = reads
		.filter(({ channel }) => listed(channel))
		.map(({ channel, readAt }) => ({
			updateOne: {
				filter: { channel, userId: user },
				update: {
					// A device whose clock is ahead must not hide what comes next.
					$max: { readAt: new Date(Math.min(Date.parse(readAt), +now)) },
				},
				upsert: true,
			},
		}));
	if (writes.length === 0) {
		return;
	}
	const save = () => ChatReadModel.bulkWrite(writes, { ordered: false });
	try {
		await save();
	} catch (error) {
		// Two devices read a channel for the first time at once: the other one
		// made the row, so this time it is only moved.
		if (!isDuplicateKeyError(error)) {
			throw error;
		}
		await save();
	}
}
