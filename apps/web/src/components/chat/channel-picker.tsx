"use client";

import type { ChatChannel } from "@hype/contracts/chat";
import { Button } from "@hype/ui/components/button";
import { PopoverSheet } from "@hype/ui/components/popover-sheet";
import { SheetBody } from "@hype/ui/components/sheet-parts";
import { ChevronDownIcon } from "lucide-react";
import { useState } from "react";
import { ChannelAvatar } from "@/components/chat/channel-avatar";
import { channelName } from "@/components/chat/channel-identity";
import { SearchPill } from "@/components/chat/search-pill";
import {
	matchesChannel,
	PICKER_SEARCH_ABOVE,
	pickerOrder,
} from "./channel-filters";
import { ChannelList } from "./channel-list";
import type { ChatChannelsQuery } from "./use-chat-channels";

/**
 * The mini chat's server selector: a dropdown of Global, then the servers
 * with players, then the rest, each with its avatar and player count, and
 * a search field once the list is long.
 */
export function ChannelPicker({
	value,
	channels,
	onPick,
}: {
	value: ChatChannel;
	channels: ChatChannelsQuery;
	onPick: (channel: ChatChannel) => void;
}) {
	const [open, setOpen] = useState(false);
	const [search, setSearch] = useState("");
	const ordered = pickerOrder(channels.data?.channels ?? []);
	const shown = ordered.filter((c) => matchesChannel(c, search));
	const name = channelName(value);

	const pick = (channel: ChatChannel) => {
		onPick(channel);
		setOpen(false);
		setSearch("");
	};

	const searchField =
		ordered.length > PICKER_SEARCH_ABOVE ? (
			<SearchPill
				className="h-9"
				label="Search servers"
				onChange={setSearch}
				value={search}
			/>
		) : null;
	const list = (
		<ChannelList
			activeId={value.id}
			compact
			empty={
				<p className="px-2 py-4 text-center text-muted-foreground text-sm">
					{search
						? "No server matches that search."
						: "No channels right now. Try again in a minute."}
				</p>
			}
			onSelect={pick}
			query={channels}
			shown={shown}
		/>
	);

	return (
		<PopoverSheet
			align="start"
			className="w-80 gap-2 rounded-2xl p-2"
			label={
				<>
					<ChannelAvatar channel={value} size="sm" />
					<span className="min-w-0 truncate font-bold text-sm">{name}</span>
					<ChevronDownIcon aria-hidden="true" />
				</>
			}
			onOpenChange={(next) => {
				setOpen(next);
				if (!next) {
					setSearch("");
				}
			}}
			open={open}
			title="Change channel"
			trigger={
				<Button
					aria-label={`Channel: ${name}. Change channel`}
					className="h-9 min-w-0 max-w-full gap-1.5 rounded-full pr-2.5 pl-1"
					variant="outline"
				/>
			}
		>
			{(sheet) =>
				sheet ? (
					<>
						{searchField ? (
							<div className="shrink-0 px-3 pb-2">{searchField}</div>
						) : null}
						<SheetBody className="px-2 pb-3">{list}</SheetBody>
					</>
				) : (
					<>
						{searchField}
						<div className="max-h-80 overflow-y-auto">{list}</div>
					</>
				)
			}
		</PopoverSheet>
	);
}
