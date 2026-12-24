"use client";

import { GLOBAL_CHANNEL } from "@hype/contracts/chat-limits";
import type { SponsorLine } from "@hype/contracts/sponsor-lines";
import { Button } from "@hype/ui/components/button";

import { ChannelView } from "./channel-view";
import { ChatPrompt } from "./chat-prompt";
import { openChannel, useOpenChannel } from "./open-channel";
import { SponsorSlot } from "./sponsor-line";
import { findChannel, useChatChannels } from "./use-chat-channels";
import { useSponsorLine } from "./use-sponsor-line";

/**
 * The chat page beside the list (chat-shell.tsx): the open channel, or the
 * prompt to pick one.
 */
export function ChatApp({
	initialSponsor = null,
}: {
	/** The sponsor line running when the page loaded (#99). */
	initialSponsor?: SponsorLine | null;
}) {
	const activeId = useOpenChannel();
	const channels = useChatChannels();
	const sponsor = useSponsorLine(initialSponsor);

	if (!activeId) {
		return (
			<ChatPrompt
				action={
					<Button
						className="mt-2 h-11 rounded-full bg-brand px-6 font-bold text-[15px] text-brand-foreground hover:bg-brand/85"
						onClick={() => openChannel(GLOBAL_CHANNEL)}
					>
						Start chatting
					</Button>
				}
				text="Global reaches players on all servers. Pick a server on the left to talk to just its players."
				title="Chat with every server"
			/>
		);
	}
	return (
		<ChannelView
			aboveComposer={
				<SponsorSlot
					line={sponsor.line}
					onClose={sponsor.close}
					onCount={sponsor.count}
				/>
			}
			channel={findChannel(channels.data, activeId)}
			channelId={activeId}
			key={activeId}
			onBack={() => openChannel(null)}
		/>
	);
}
