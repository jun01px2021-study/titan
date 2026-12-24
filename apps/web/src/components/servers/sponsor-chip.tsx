"use client";

import { Badge } from "@hype/ui/components/badge";
import {
	Tooltip,
	TooltipContent,
	TooltipTrigger,
} from "@hype/ui/components/tooltip";
import { cn } from "@hype/ui/lib/utils";
import { StarIcon } from "lucide-react";

import { PlayerName } from "@/components/flair/player-name";
import { PlayerRole } from "@/components/player/player-level";
import { AuthorAvatar } from "@/components/social/author";
import { PlayerLink } from "@/components/social/profile-hover";

import type { ServerSponsor } from "./types";

/**
 * "★ Sponsored by <player>" (#956, #1169): the sponsor as the feed draws a
 * player (picture, name colour and style, role, Contributor and guild marks),
 * and their player card on hover, focus or a tap (a bottom sheet on phones).
 * A private profile's card says so itself. One chip for the server list and the
 * server page.
 */
export function SponsorChip({
	sponsor,
	className,
}: {
	sponsor: ServerSponsor;
	className?: string;
}) {
	const name = sponsor.name || sponsor.steamId;
	return (
		<Badge
			className={cn(
				"max-w-full gap-1 overflow-visible bg-brand/20 pl-1.5 text-foreground",
				className
			)}
			variant="secondary"
		>
			<Tooltip>
				<TooltipTrigger
					render={<span className="inline-flex shrink-0 items-center gap-1" />}
				>
					<StarIcon aria-hidden className="size-3 fill-current" />
					Sponsored by
				</TooltipTrigger>
				<TooltipContent>
					{name} sponsors this server and earns 5X XP on it.
				</TooltipContent>
			</Tooltip>
			<PlayerLink
				className="inline-flex min-w-0 items-center gap-1 hover:underline"
				steamId={sponsor.steamId}
				tapOpensCard
			>
				<AuthorAvatar author={sponsor} className="size-4" size="sm" />
				<PlayerName
					birthday={sponsor.birthday}
					className="truncate"
					flair={sponsor.flair}
					nameColor={sponsor.nameColor}
					steamId={sponsor.steamId}
					tags={sponsor.tags}
				>
					{name}
				</PlayerName>
			</PlayerLink>
			<PlayerRole marks="icon" steamId={sponsor.steamId} />
		</Badge>
	);
}
