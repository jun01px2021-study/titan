// How a conversation is cut into runs: messages by one player shortly after
// each other share one name, one picture and one time.

/** Messages closer together than this share one time under the last one. */
const RUN_MS = 5 * 60_000;

export interface RunMessage {
	at: string;
	mine: boolean;
	/** Who wrote it, in a chat of several players; null: the account is gone. */
	sender?: { steamId: string } | null;
}

/**
 * `message` ends a run: its time shows under it. So does the last one that was
 * read (`isRead`), with the ticks that say so.
 */
export function endsRun<Message extends RunMessage>(
	message: Message,
	next: Message | undefined,
	isRead: (message: Message) => boolean
): boolean {
	return !(
		next &&
		next.mine === message.mine &&
		next.sender?.steamId === message.sender?.steamId &&
		isRead(next) === isRead(message) &&
		Date.parse(next.at) - Date.parse(message.at) < RUN_MS
	);
}
