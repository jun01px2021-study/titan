"use client";

import type { ChatAuthor } from "@hype/contracts/chat";
import { Button } from "@hype/ui/components/button";
import { PopoverSheet } from "@hype/ui/components/popover-sheet";
import { ScrollArea } from "@hype/ui/components/scroll-area";
import { SheetBody } from "@hype/ui/components/sheet-parts";
import { UsersIcon } from "lucide-react";
import { AuthorAvatar, AuthorName, LevelPill } from "@/components/chat/author";
import { PlayerMarks } from "@/components/social/player-marks";
import { RoleMarks } from "@/components/social/role-mark";

/**
 * Header button of an open channel: how many players are in it, and who
 * (a list linking to each profile: a popover, a drawer on a phone).
 */
export function ChannelPlayers({ players }: { players: ChatAuthor[] }) {
	const count = players.length;
	const list = (
		<ul className="space-y-1 px-3 pb-3">
			{players.map((player) => (
				<li className="flex items-center gap-2.5 py-1" key={player.steamId}>
					<AuthorAvatar author={player} size="sm" />
					<AuthorName author={player} className="min-w-0 truncate" />
					<RoleMarks player={player} />
					<LevelPill author={player} />
					<PlayerMarks player={player} />
				</li>
			))}
		</ul>
	);
	const nobody = (
		<p className="px-3 pb-3 text-muted-foreground text-sm">
			Nobody is currently in this channel.
		</p>
	);
	const everyone = count === 0 ? nobody : list;
	return (
		<PopoverSheet
			align="end"
			className="w-72 p-0"
			fit
			label={
				<>
					<UsersIcon /> {count}
				</>
			}
			title="In this channel"
			trigger={
				<Button
					aria-label={`${count} player${count === 1 ? "" : "s"} in this channel`}
					className="rounded-full"
					size="sm"
					type="button"
					variant="ghost"
				/>
			}
		>
			{(sheet) =>
				sheet ? (
					<SheetBody className="flex-auto px-1 pt-1">{everyone}</SheetBody>
				) : (
					<>
						<p className="px-3 pt-3 font-bold text-sm">In this channel</p>
						{count === 0 ? (
							nobody
						) : (
							<ScrollArea className="max-h-80">{list}</ScrollArea>
						)}
					</>
				)
			}
		</PopoverSheet>
	);
}
