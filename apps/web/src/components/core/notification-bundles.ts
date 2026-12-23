// The rows of the notifications popover and page: several things of one kind
// one player did close together are one row, "liked 5 of your posts", which
// opens to each of them (#1662).
import type { CoreNotification } from "@/components/core/types";
import {
	groupNotifications,
	type NotificationEntry,
} from "./notification-groups";
import { splitAction } from "./notification-text";

/** The longest pause between two that still belong together. */
export const CLOSE_MS = 60 * 60_000;

/**
 * What can be counted, by how the message starts, and how the count reads.
 * Nothing that waits for an answer (invites, trade offers) is in here: each
 * of those keeps its own row.
 */
const KINDS: readonly (readonly [RegExp, (count: number) => string])[] = [
	[/^liked your post$/u, (n) => `liked ${n} of your posts`],
	[/^liked your comment$/u, (n) => `liked ${n} of your comments`],
	[/^liked your forum comment$/u, (n) => `liked ${n} of your forum comments`],
	[/^reacted to your thread$/u, (n) => `reacted to ${n} of your threads`],
	[/^commented(?: on your post)?$/u, (n) => `commented ${n} times`],
	[/^replied to (?:you|your comment)$/u, (n) => `replied to you ${n} times`],
	[/^replied$/u, (n) => `replied ${n} times`],
	[/^mentioned you\b/u, (n) => `mentioned you ${n} times`],
	[
		/^posted a comment on your profile$/u,
		(n) => `posted ${n} comments on your profile`,
	],
];

interface Open {
	/** The time of the last one that joined. */
	at: number;
	entries: NotificationEntry[];
	kind: number;
}

const timeOf = (entry: NotificationEntry) => Date.parse(entry.item.createdAt);

/** Which kind one player's row is of; -1 for a row that stays alone. */
function kindOf(entry: NotificationEntry): number {
	if (entry.actors.length !== 1 || entry.rest === null || !entry.item.href) {
		return -1;
	}
	const { action } = splitAction(entry.rest);
	return KINDS.findIndex(([starts]) => starts.test(action));
}

function bundleOf({ entries, kind }: Open): NotificationEntry | undefined {
	const [first] = entries;
	const counted = KINDS[kind]?.[1];
	if (!(first && counted) || entries.length < 2) {
		return first;
	}
	return {
		...first,
		bundle: { action: counted(entries.length), parts: entries },
		ids: entries.flatMap((entry) => entry.ids),
		read: entries.every((entry) => entry.read),
	};
}

/** The rows to show for a list of notifications, in the order of the list. */
export function notificationRows(
	items: CoreNotification[]
): NotificationEntry[] {
	const rows: Open[] = [];
	const last = new Map<string, Open>();
	for (const entry of groupNotifications(items)) {
		const kind = kindOf(entry);
		const key = `${entry.actors[0]?.steamId} ${kind}`;
		const at = timeOf(entry);
		const open = kind < 0 ? undefined : last.get(key);
		if (open && Math.abs(open.at - at) <= CLOSE_MS) {
			open.entries.push(entry);
			open.at = at;
			continue;
		}
		const row: Open = { at, entries: [entry], kind };
		rows.push(row);
		if (kind >= 0) {
			last.set(key, row);
		}
	}
	return rows.flatMap((row) => bundleOf(row) ?? []);
}

/** What the press of a row is called: its message, or that it opens. */
export function rowLabel({ bundle, item, read }: NotificationEntry): string {
	const says = bundle
		? `${item.actor?.name ?? "A player"} ${bundle.action}. Show each one`
		: `${item.title || item.type}. ${item.message}`;
	return read ? says : `Unread: ${says}`;
}
