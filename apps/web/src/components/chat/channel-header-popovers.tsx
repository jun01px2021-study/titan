"use client";

import type { ChatAuthor, ChatChannel } from "@hype/contracts/chat";
import { Button } from "@hype/ui/components/button";
import { PopoverSheet } from "@hype/ui/components/popover-sheet";
import { SheetBody } from "@hype/ui/components/sheet-parts";
import { cn } from "@hype/ui/lib/utils";
import { InfoIcon } from "lucide-react";
import Link from "next/link";
import type { ReactElement, ReactNode } from "react";
import { Flag } from "@/components/core/flag";
import { OpenSection } from "@/components/core/open-section";
import { AwayMark } from "@/components/core/presence-dot";
import { PlayerMarks } from "@/components/social/player-marks";

import { AuthorAvatar, AuthorName, LevelPill, RoleBadge } from "./author";
import { countryCode, slotsLabel, slotsText } from "./channel-identity";

/*
 * The channel header's popovers (drawers on a phone). A chunk of their own: channel-header-actions
 * draws the buttons and mounts each popover, open, on its first press (see
 * core/lazy-menu.tsx).
 */

/** Who is in the channel. */
export function ChannelPlayersPopover({
	players,
	trigger,
	label,
}: {
	players: ChatAuthor[];
	trigger: ReactElement;
	/** The trigger's content (icon and count). */
	label: ReactNode;
}) {
	const list = (sheet: boolean) =>
		players.length === 0 ? (
			<p className="text-muted-foreground text-sm">
				Nobody is playing here right now.
			</p>
		) : (
			<ul
				className={cn(
					"-mx-1 space-y-0.5",
					sheet ? null : "max-h-72 overflow-y-auto"
				)}
			>
				{players.map((player) => (
					<li
						className="flex items-center gap-2.5 rounded-lg px-1 py-1"
						key={player.steamId}
					>
						<span aria-hidden="true">
							<AuthorAvatar author={player} size="sm" />
						</span>
						<AuthorName author={player} className="min-w-0 truncate text-sm" />
						<RoleBadge badge={player.badge} />
						<LevelPill author={player} />
						<PlayerMarks player={player} />
						{player.away ? <AwayMark /> : null}
					</li>
				))}
			</ul>
		);
	return (
		<PopoverSheet
			align="end"
			className="w-72 rounded-xl p-3"
			defaultOpen
			fit
			label={label}
			title="In this channel"
			trigger={trigger}
		>
			{(sheet) =>
				sheet ? (
					<SheetBody className="flex-auto px-4 pt-1 pb-4">
						{list(true)}
					</SheetBody>
				) : (
					<>
						<p className="font-bold text-sm">In this channel</p>
						{list(false)}
					</>
				)
			}
		</PopoverSheet>
	);
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
	return (
		<div className="flex items-baseline justify-between gap-3 text-sm">
			<dt className="text-muted-foreground">{label}</dt>
			<dd className="min-w-0 truncate text-right font-medium">{children}</dd>
		</div>
	);
}

/** Where the server is, its map and players, a way to join. */
export function ChannelInfoPopover({
	channel,
	trigger,
}: {
	channel: ChatChannel;
	trigger: ReactElement;
}) {
	const code = countryCode(channel);
	const global = channel.kind === "global";
	const title = global ? "Global chat" : "Server details";
	const facts = (
		<>
			{global ? (
				<p className="text-muted-foreground text-sm">
					Messages from every server and from the website, in one channel.
				</p>
			) : (
				<dl className="space-y-1.5">
					{code ? (
						<Fact label="Country">
							<span className="inline-flex items-center gap-1.5">
								<Flag code={code} />
								{code}
							</span>
						</Fact>
					) : null}
					<Fact label="Map">{channel.map || "Unknown"}</Fact>
					<Fact label="Players">
						<span aria-hidden="true" className="tabular-nums">
							{slotsText(channel)}
						</span>
						<span className="sr-only">{slotsLabel(channel)}</span>
					</Fact>
				</dl>
			)}
			<OpenSection href="/servers">
				<Button
					className="w-full rounded-full"
					nativeButton={false}
					render={<Link href="/servers" />}
					size="sm"
				>
					{global ? "Browse servers" : "Join from the server list"}
				</Button>
			</OpenSection>
		</>
	);
	return (
		<PopoverSheet
			align="end"
			className="w-72 rounded-xl p-3"
			defaultOpen
			fit
			label={<InfoIcon />}
			title={title}
			trigger={trigger}
		>
			{(sheet) =>
				sheet ? (
					<SheetBody className="flex-auto space-y-3 px-4 pt-1 pb-4">
						{facts}
					</SheetBody>
				) : (
					<>
						<p className="font-bold text-sm">{title}</p>
						{facts}
					</>
				)
			}
		</PopoverSheet>
	);
}
