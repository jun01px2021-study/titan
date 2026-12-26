// The parts of packages/site the launcher's chat list draws the servers with
// (#2036), declared as in site-modules.d.ts.

declare module "@hype/site/components/chat/channel-avatar" {
	import type { ChatChannel } from "@hype/contracts/chat";
	import type { ComponentType } from "react";

	export const ChannelAvatar: ComponentType<{
		channel: ChatChannel;
		className?: string;
		size?: "lg" | "md" | "sm";
	}>;
}

declare module "@hype/site/components/chat/channel-last" {
	import type { ChatChannel, ChatChannelLast } from "@hype/contracts/chat";

	export type LiveLasts = ReadonlyMap<
		string,
		{ id: string; last: ChatChannelLast; steamId: string }
	>;

	export function withLasts(
		channels: readonly ChatChannel[],
		lasts: LiveLasts
	): ChatChannel[];
}

declare module "@hype/site/components/chat/channel-row" {
	import type { ChatChannel } from "@hype/contracts/chat";
	import type { ComponentType } from "react";

	export const ChannelRegion: ComponentType<{ channel: ChatChannel }>;

	export const ChannelRow: ComponentType<{
		active: boolean;
		channel: ChatChannel;
		compact?: boolean;
		emotes: Record<string, string>;
		onSelect: (channel: ChatChannel) => void;
	}>;
}

declare module "@hype/site/components/chat/chat-drafts" {
	export interface ChatDraft {
		players: readonly { steamId: string; text: string }[];
		text: string;
	}

	export const EMPTY_DRAFT: ChatDraft;

	export function draftKey(userId: string | undefined, chat: string): string;

	export function useChatDraft(
		key: string
	): readonly [ChatDraft, (next: ChatDraft) => void];
}

declare module "@hype/site/components/chat/use-lasts" {
	import type { ChatStreamEvents } from "@hype/contracts/chat";
	import type { LiveLasts } from "@hype/site/components/chat/channel-last";

	export interface LastsHandlers {
		onBlocks: (data: ChatStreamEvents["blocks"]) => void;
		onDelete: (data: ChatStreamEvents["delete"]) => void;
		onMessage: (data: ChatStreamEvents["message"]) => void;
		onResync: () => void;
	}

	export function useLasts(): {
		emotes: Record<string, string>;
		handlers: LastsHandlers;
		lasts: LiveLasts;
	};
}

declare module "@hype/site/components/servers/modes" {
	export function modeCover(key: string): string;

	/** The part of a server its mode is told by. */
	export function modeOf(server: {
		state: { map: string; mapCover?: string; mission?: string } | null;
		tags: readonly string[];
	}): { key: string; label: string };
}

declare module "@hype/site/hooks/use-rendered" {
	import type { RefObject } from "react";

	export function useRendered(ref: RefObject<HTMLElement | null>): boolean;
}
