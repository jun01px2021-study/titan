import type { ChatChannel } from "@hype/contracts/chat";
import type { ChannelFilter } from "@hype/contracts/chat-view";
import {
	CHANNEL_FILTERS,
	filterChannels,
	filterCounts,
	matchesChannel,
} from "@hype/contracts/chat-view";
import { withLasts } from "@hype/site/components/chat/channel-last";
import { ChannelRow } from "@hype/site/components/chat/channel-row";
import { useRendered } from "@hype/site/hooks/use-rendered";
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
import { ChevronDownIcon, SearchIcon } from "lucide-react";
import {
	useDeferredValue,
	useLayoutEffect,
	useMemo,
	useRef,
	useState,
} from "react";

import type { ChatPlace } from "../lib/chat-place";
import { formatNumber } from "../lib/format";
import { useLiveLast } from "../lib/use-live-last";
import { PrivateChatList } from "./private-chat";

// The chat page's left pane, as on the website (chat/channel-list-pane,
// channel-filter-menu, search-pill): the title with the "Show" filter, the
// round search, then Global and the servers in the website's own rows, and
// under them
// the guild, the groups and the players you wrote with (#2034).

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
	channels: listed,
	emotes,
	onSelect,
	place,
	selected,
}: {
	/** Opens scrolled to the private chats. */
	atMessages: boolean;
	channels: ChatChannel[];
	/** Lowercased emote name → image URL, for the newest messages. */
	emotes: Record<string, string>;
	onSelect: (id: string) => void;
	/** The open private chat. */
	place: ChatPlace | null;
	selected: string | null;
}) {
	const root = useRef<HTMLElement>(null);
	const live = useLiveLast(useRendered(root));
	const channels = useMemo(
		() => withLasts(listed, live.lasts),
		[listed, live.lasts]
	);
	const allEmotes = useMemo(
		() => ({ ...emotes, ...live.emotes }),
		[emotes, live.emotes]
	);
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
		<nav aria-label="Chat channels" className="flex h-full flex-col" ref={root}>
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
								emotes={allEmotes}
								key={c.id}
								onSelect={({ id }) => onSelect(id)}
							/>
						))}
					</ul>
				)}
				<PrivateChatList place={place} q={q} ref={messages} />
			</div>
		</nav>
	);
}
