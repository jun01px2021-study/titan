import type { PublicBan, PublicBanType } from "@hype/contracts/public-bans";
import { cn } from "@hype/ui/lib/utils";
import { BanIcon, MessageSquareOffIcon, MicOffIcon } from "lucide-react";

import { ViewerDate } from "@/components/core/viewer-date";
import { PlayerPicture } from "@/components/player/player-picture";
import { PlayerBadges } from "@/components/player/row-badges";
import { Highlight } from "@/components/site/highlight";
import { PlayerLink } from "@/components/social/profile-hover";
import {
	banDurationLabel,
	banHasEnded,
	endedWithSourceBans,
} from "@/lib/ban-board";

const TYPES = {
	ban: { Icon: BanIcon, label: "Ban" },
	gag: { Icon: MessageSquareOffIcon, label: "Gag" },
	mute: { Icon: MicOffIcon, label: "Mute" },
} as const;

/** Ban, Mute (voice chat) or Gag (text chat), with its icon. */
export function BanType({ type }: { type: PublicBanType | undefined }) {
	// An answer cached before types came has none: those are all bans.
	const { Icon, label } = TYPES[type ?? "ban"];
	return (
		<span className="inline-flex items-center gap-1.5 whitespace-nowrap font-medium">
			<Icon aria-hidden className="size-3.5 text-muted-foreground" />
			{label}
		</span>
	);
}

/** The banned player: picture, name and career level, linking to their profile. */
export function BanPlayer({
	ban,
	words = [],
	className,
}: {
	ban: PublicBan;
	/** Searched words, marked in the name. */
	words?: readonly string[];
	className?: string;
}) {
	const { player } = ban;
	return (
		<PlayerLink
			className={cn(
				"flex min-w-0 items-center gap-2 font-medium hover:underline",
				className
			)}
			steamId={player.steamId}
		>
			<PlayerPicture player={player} size="sm" />
			<span className="truncate">
				<Highlight text={player.name || player.steamId} words={words} />
			</span>
			<PlayerBadges steamId={player.steamId} />
		</PlayerLink>
	);
}

/** The day the ban was issued, in the viewer's time zone, and its number. */
export function BanIssued({ ban }: { ban: PublicBan }) {
	return (
		<span className="flex flex-col">
			<ViewerDate at={ban.createdAt} className="whitespace-nowrap" />
			<span className="break-all text-muted-foreground text-xs tabular-nums">
				#{ban.id}
			</span>
		</span>
	);
}

/**
 * How long the ban runs: "Permanent", or the length and when it ends
 * ("7 days", "Ends Mar 4, 2026"). An old mute or gag that had time left says
 * it ended with SourceBans.
 */
export function BanLength({ ban, now }: { ban: PublicBan; now: number }) {
	const duration = banDurationLabel(ban);
	if (endedWithSourceBans(ban, now)) {
		return (
			<span className="flex flex-col">
				<span className="whitespace-nowrap">{duration ?? "Permanent"}</span>
				<span className="text-muted-foreground text-xs">
					Ended with SourceBans
				</span>
			</span>
		);
	}
	if (ban.permanent || !ban.expiresAt) {
		return <span className="font-medium">Permanent</span>;
	}
	return (
		<span className="flex flex-col">
			{duration ? <span className="whitespace-nowrap">{duration}</span> : null}
			<span
				className={cn(
					"whitespace-nowrap",
					duration && "text-muted-foreground text-xs"
				)}
			>
				{banHasEnded(ban, now) ? "Ended" : "Ends"}{" "}
				<ViewerDate at={ban.expiresAt} />
			</span>
		</span>
	);
}
