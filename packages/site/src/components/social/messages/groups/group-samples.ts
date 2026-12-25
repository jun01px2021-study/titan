// Layout-only samples for the loading screen of a guild or group chat; they
// are measured by Skullet and never shown.
import { SAMPLE_FOLLOWS } from "@/components/social/social-samples";

import { SAMPLE_MESSAGES } from "../message-samples";
import type { ChatCard, ChatMessageView } from "./group-queries";

export const SAMPLE_CHAT: ChatCard = {
	guild: null,
	id: "sample",
	kind: "group",
	memberCount: 8,
	muted: false,
	name: "Payload night crew",
	picture: null,
	ref: "guild",
};

export const SAMPLE_GROUP_MESSAGES: ChatMessageView[] = SAMPLE_MESSAGES.map(
	({ at, id, mine, seq, text }, i) => ({
		at,
		canRemove: false,
		id,
		mine,
		removed: false,
		sender: SAMPLE_FOLLOWS[i % SAMPLE_FOLLOWS.length]?.player ?? null,
		seq,
		text,
	})
);
