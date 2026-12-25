import type { ChatChannel } from "@hype/contracts/chat";

import { locationOf } from "@/components/servers/locations";

// How a channel is shown is shared with the launcher (@hype/contracts/chat-view).
export {
	channelName,
	channelStub,
	channelSubline,
	countryCode,
	slotsLabel,
	slotsText,
} from "@hype/contracts/chat-view";

/** Where a server stands, as the server browser names it. Null for Global. */
export const channelRegion = (channel: ChatChannel): string | null =>
	channel.kind === "global"
		? null
		: (locationOf(channel.countryId)?.label ?? channel.countryId) || null;

/** The chat page, opened on `channelId` when given (`/chat?channel=`). */
export const chatHref = (channelId?: string | null): string =>
	channelId ? `/chat?channel=${encodeURIComponent(channelId)}` : "/chat";
