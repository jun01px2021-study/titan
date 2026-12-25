// What the open page tells by itself, in its own time: notification types, or
// the address a notification opens. The corner notice
// (components/notify/system-notice.tsx) leaves those out, so it does not name
// the winner of a draw that is still running on screen, or cover the chat
// that already shows the message. The bell keeps every one of them.

const told = new Map<string, number>();

/** Call it from an effect; it gives back the way to undo it. */
export function tellHere(what: readonly string[]): () => void {
	for (const key of what) {
		told.set(key, (told.get(key) ?? 0) + 1);
	}
	return () => {
		for (const key of what) {
			told.set(key, (told.get(key) ?? 0) - 1);
		}
	};
}

export function isToldHere(notice: {
	href?: string | null;
	type: string;
}): boolean {
	return [notice.type, notice.href].some(
		(key) => key && (told.get(key) ?? 0) > 0
	);
}
