import type { ChatChannel } from "@hype/contracts/chat";
import type { ChannelFilter, ChannelState } from "@hype/contracts/chat-view";
import {
	CHANNEL_FILTERS,
	channelName,
	channelState,
	channelSubline,
	filterChannels,
	filterCounts,
	matchesChannel,
	slotsLabel,
	slotsText,
} from "@hype/contracts/chat-view";
import { Button } from "@hype/ui/components/button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuRadioGroup,
	DropdownMenuRadioItem,
	DropdownMenuTrigger,
} from "@hype/ui/components/dropdown-menu";
import {
	InputGroup,
	InputGroupAddon,
	InputGroupInput,
} from "@hype/ui/components/input-group";
import { useListMemory } from "@hype/ui/hooks/use-list-memory";
import { defineList, oneOf } from "@hype/ui/lib/list-memory";
import { cn } from "cn";
import { ChevronDownIcon, SearchIcon } from "lucide-react";
import { useDeferredValue, useLayoutEffect, useRef, useState } from "react";

import type { ChatPlace } from "../lib/chat-place";
import { formatNumber } from "../lib/format";
import { ChannelAvatar } from "./chat-parts";
import { PrivateChatList } from "./private-chat";

// The chat page's left pane, as on the website (chat/channel-list-pane,
// channel-row, channel-filter-menu, search-pill): the title with the
// "Show" filter, the round search, then Global and the servers, and under them
// the guild, the groups and the players you wrote with (#2034).

const STATE_DOT: Record<ChannelState, string> = {
	empty: "bg-muted-foreground/50",
	filling: "bg-warning",
	playing: "bg-success",
	unavailable: "bg-muted-foreground/30",
};

/** What the pane keeps for the next visit (#1623). */
const CHANNEL_LIST = defineList<{ show: ChannelFilter }>("chat-channels", {
	show: oneOf(
		CHANNEL_FILTERS.map(({ id }) => id),
		"all"
	),
});

const EMPTY_TEXT: Record<ChannelFilter, string> = {
	all: "No channels right now. Try again in a minute.",
	empty: "Every open server has players right now.",
	players: "Nobody is on a server right now.",
};

const labelOf = (filter: ChannelFilter) =>
	CHANNEL_FILTERS.find((f) => f.id === filter)?.label ?? "All";

function FilterMenu({
	counts,
	onChange,
	value,
}: {
	counts: Record<ChannelFilter, number>;
	onChange: (filter: ChannelFilter) => void;
	value: ChannelFilter;
}) {
	return (
		<DropdownMenu>
			<DropdownMenuTrigger
				render={
					<Button
						aria-label={`Show: ${labelOf(value)}`}
						className="h-9 rounded-full px-3.5 font-bold text-[15px]"
						variant="outline"
					/>
				}
			>
				{labelOf(value)}
				<ChevronDownIcon aria-hidden="true" />
			</DropdownMenuTrigger>
			<DropdownMenuContent align="end" className="w-52 rounded-xl p-1.5">
				<DropdownMenuRadioGroup
					onValueChange={(next) => onChange(next as ChannelFilter)}
					value={value}
				>
					{CHANNEL_FILTERS.map((filter) => (
						<DropdownMenuRadioItem
							className="rounded-lg py-2 pl-2.5 text-[15px]"
							key={filter.id}
							value={filter.id}
						>
							<span className="flex-1">{filter.label}</span>
							<span className="text-muted-foreground tabular-nums">
								{formatNumber(counts[filter.id])}
							</span>
						</DropdownMenuRadioItem>
					))}
				</DropdownMenuRadioGroup>
			</DropdownMenuContent>
		</DropdownMenu>
	);
}

function ChannelRow({
	active,
	channel,
	onSelect,
}: {
	active: boolean;
	channel: ChatChannel;
	onSelect: (id: string) => void;
}) {
	if (!channel.joinable) {
		return (
			<li
				aria-disabled="true"
				className="flex items-center gap-3 rounded-2xl px-3 py-2.5 opacity-60"
				title="This server is offline"
			>
				<ChannelAvatar channel={channel} />
				<span className="min-w-0 flex-1">
					<span className="block truncate font-bold text-[15px] text-muted-foreground">
						Unavailable
					</span>
					<span className="block truncate text-muted-foreground text-sm">
						Server is offline
					</span>
				</span>
			</li>
		);
	}
	const name = channelName(channel);
	return (
		<li>
			<button
				aria-current={active ? "true" : undefined}
				className={cn(
					"flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left outline-none transition-colors hover:bg-tint focus-visible:ring-2 focus-visible:ring-ring",
					active && "bg-tint"
				)}
				data-chat-channel
				onClick={() => onSelect(channel.id)}
				title={name}
				type="button"
			>
				<ChannelAvatar channel={channel} />
				<span className="min-w-0 flex-1">
					<span className="flex items-baseline justify-between gap-2">
						<span className="truncate font-bold text-[15px]">{name}</span>
						<span className="shrink-0 text-muted-foreground text-sm tabular-nums">
							<span aria-hidden="true">{slotsText(channel)}</span>
							<span className="sr-only">{slotsLabel(channel)}</span>
						</span>
					</span>
					<span className="mt-0.5 flex items-center gap-1.5 text-muted-foreground text-sm">
						<span
							aria-hidden="true"
							className={cn(
								"inline-block size-2 shrink-0 rounded-full",
								STATE_DOT[channelState(channel)]
							)}
						/>
						<span className="truncate">{channelSubline(channel)}</span>
					</span>
				</span>
			</button>
		</li>
	);
}

/**
 * With a private chat open or messages to read, the list opens at Messages:
 * the servers would hide them. Decided as the page opens, and never once the
 * player scrolled.
 */
function useStartAtMessages(wanted: boolean, shown: boolean) {
	const scroller = useRef<HTMLDivElement>(null);
	const messages = useRef<HTMLElement>(null);
	const waiting = useRef(wanted);
	// biome-ignore lint/correctness/useExhaustiveDependencies: `shown` only runs it again
	useLayoutEffect(() => {
		const box = scroller.current;
		// A small window hides the list while a chat is open: it has no height.
		if (!(waiting.current && box?.clientHeight)) {
			return;
		}
		waiting.current = false;
		if (box.scrollTop === 0 && messages.current) {
			box.scrollTop = messages.current.offsetTop;
		}
	}, [shown]);
	return { messages, scroller };
}

/**
 * The list pane: "Chat" with the filter pill, the search pill, then the
 * channels (offline servers stay listed, dimmed) and the private chats.
 * Search matches a server's name, map or country and a chat's name; the
 * filter counts come from the whole list of channels.
 */
export function ChannelList({
	atMessages,
	channels,
	onSelect,
	place,
	selected,
}: {
	/** Opens scrolled to the private chats. */
	atMessages: boolean;
	channels: ChatChannel[];
	onSelect: (id: string) => void;
	/** The open private chat. */
	place: ChatPlace | null;
	selected: string | null;
}) {
	const [search, setSearch] = useState("");
	const { reset, set, values } = useListMemory(CHANNEL_LIST);
	const filter = values.show;
	const q = useDeferredValue(search.trim());
	const { messages, scroller } = useStartAtMessages(
		atMessages,
		place === null && selected === null
	);
	const shown = filterChannels(
		channels.filter((c) => matchesChannel(c, q)),
		filter
	);
	return (
		<nav aria-label="Chat channels" className="flex h-full flex-col">
			<div className="space-y-3 px-4 pt-5 pb-3">
				<div className="flex items-center justify-between gap-3">
					<h2 className="font-display font-extrabold text-[28px] uppercase leading-none">
						Chat
					</h2>
					<FilterMenu
						counts={filterCounts(channels)}
						onChange={(show) => set({ show })}
						value={filter}
					/>
				</div>
				<InputGroup className="h-10 rounded-full">
					<InputGroupAddon className="pl-3.5">
						<SearchIcon aria-hidden="true" />
					</InputGroupAddon>
					<InputGroupInput
						aria-label="Search servers and players"
						className="text-[15px]"
						onChange={(event) => setSearch(event.target.value)}
						placeholder="Search servers and players"
						type="search"
						value={search}
					/>
				</InputGroup>
			</div>
			<div
				className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 pb-3"
				ref={scroller}
			>
				{shown.length === 0 ? (
					<div className="space-y-3 px-3 py-6 text-center">
						<p className="text-muted-foreground text-sm">
							{q
								? "No server matches that search. Try a map, a country or part of a name."
								: EMPTY_TEXT[filter]}
						</p>
						{filter === "all" ? null : (
							<Button onClick={reset} size="sm" variant="outline">
								Show all channels
							</Button>
						)}
					</div>
				) : (
					<ul aria-label="Channels" className="space-y-0.5">
						{shown.map((c) => (
							<ChannelRow
								active={c.id === selected}
								channel={c}
								key={c.id}
								onSelect={onSelect}
							/>
						))}
					</ul>
				)}
				<PrivateChatList place={place} q={q} ref={messages} />
			</div>
		</nav>
	);
}
