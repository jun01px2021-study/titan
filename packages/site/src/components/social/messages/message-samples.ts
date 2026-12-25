// Layout-only samples for the loading screens of private messages; they are
// measured by Skullet and never shown.
import { SAMPLE_FOLLOWS } from "@/components/social/social-samples";

import type { ConversationView, InboxRow } from "./message-queries";

const AT = "2026-12-10T12:00:00.000Z";

const TEXTS = [
	"Hello, are you up for a few games later?",
	"Sure, which server?",
	"The payload one, around eight.",
	"See you there, I will bring a friend who plays Medic.",
	"Great, he can take over from me then.",
];

const text = (i: number) => TEXTS[i % TEXTS.length] ?? "";

export const SAMPLE_INBOX: InboxRow[] = SAMPLE_FOLLOWS.map(({ player }, i) => ({
	last: { at: AT, id: `sample-${i}`, mine: i % 3 === 0, seq: 1, text: text(i) },
	player,
	unread: i < 2 ? 1 : 0,
}));

export const SAMPLE_MESSAGES: ConversationView["items"] = TEXTS.map(
	(line, i) => ({
		at: AT,
		id: `sample-${i}`,
		mine: i % 2 === 0,
		seq: TEXTS.length - i,
		text: line,
	})
);

export const SAMPLE_PLAYER = SAMPLE_FOLLOWS[0]?.player;
