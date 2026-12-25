// The newest message of each channel as the live stream brings it, laid over
// the list the server sent (titantf/titan#2036). Pure; the hook that owns the
// stream is use-live-last.ts.
import type {
	ChatChannel,
	ChatChannelLast,
	ChatMessage,
} from "@hype/contracts/chat";
import { GLOBAL_CHANNEL } from "@hype/contracts/chat-limits";
import { chatPreview } from "@hype/contracts/chat-view";

interface LiveLast {
	/** The message, to take it out again when it is deleted. */
	id: string;
	last: ChatChannelLast;
	/** Its writer, to take it out when the viewer blocks them. */
	steamId: string;
}

/** Channel id → its newest message since the stream opened. */
export type LiveLasts = ReadonlyMap<string, LiveLast>;

export const NO_LASTS: LiveLasts = new Map();

/** A new message is the newest of its channel, and of all servers (Global). */
export function withMessage(lasts: LiveLasts, item: ChatMessage): LiveLasts {
	const entry: LiveLast = {
		id: item.id,
		last: {
			at: item.createdAt,
			author: item.author.name,
			message: chatPreview(item.message, item.mentions),
			mine: item.mine,
		},
		steamId: item.author.steamId,
	};
	return new Map(lasts).set(item.channel, entry).set(GLOBAL_CHANNEL, entry);
}

const without = (
	lasts: LiveLasts,
	gone: (entry: LiveLast) => boolean
): LiveLasts => new Map([...lasts].filter(([, entry]) => !gone(entry)));

/** A deleted message leaves every line it stood on. */
export const withoutMessage = (lasts: LiveLasts, id: string): LiveLasts =>
	without(lasts, (entry) => entry.id === id);

/** So do the messages of the players the viewer blocks. */
export const withoutPlayers = (
	lasts: LiveLasts,
	steamIds: readonly string[]
): LiveLasts => without(lasts, (entry) => steamIds.includes(entry.steamId));

/** The channels with the newer of the two: what the list says, or the stream. */
export const withLasts = (
	channels: readonly ChatChannel[],
	lasts: LiveLasts
): ChatChannel[] =>
	channels.map((channel) => {
		const live = channel.joinable ? lasts.get(channel.id)?.last : undefined;
		return live && live.at >= (channel.last?.at ?? "")
			? { ...channel, last: live }
			: channel;
	});
