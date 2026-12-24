import {
	CONTEST_TYPE_LABEL,
	type ContestType,
} from "@hype/contracts/art-contests";
import type { Contest } from "@hype/contracts/art-contests-schemas";
import { Badge } from "@hype/ui/components/badge";
import { cn } from "@hype/ui/lib/utils";
import { CircleUserRoundIcon, ImageIcon, type LucideIcon } from "lucide-react";
import Link from "next/link";

import { PlayerName } from "@/components/flair/player-name";
import { RelativeTime } from "@/components/site/relative-time";
import { countLabel } from "@/lib/format";

import { PHASE_LABEL, phaseDate } from "./phase";

const TYPE_ICON: Record<ContestType, LucideIcon> = {
	avatarFrame: CircleUserRoundIcon,
	banner: ImageIcon,
};

/** The winner's art, or the contest's kind while there is no winner. */
function CardArt({ contest }: { contest: Contest }) {
	const Icon = TYPE_ICON[contest.type];
	const art = contest.winner?.entry;
	return (
		<div className="flex aspect-[16/7] items-center justify-center overflow-hidden bg-tint">
			{art ? (
				// biome-ignore lint/performance/noImgElement: a player's upload, served from the media storage
				<img
					alt={art.title}
					className={cn(
						"size-full",
						contest.type === "banner" ? "object-cover" : "object-contain p-3"
					)}
					height={art.picture.height}
					loading="lazy"
					src={art.picture.url}
					width={art.picture.width}
				/>
			) : (
				<Icon aria-hidden className="size-10 text-muted-foreground" />
			)}
		</div>
	);
}

/** One contest in the list. */
export function ContestCard({ contest }: { contest: Contest }) {
	const { at, prefix } = phaseDate(contest);
	const open = contest.phase === "submissions" || contest.phase === "voting";
	const author = contest.winner?.entry.author;
	return (
		<Link
			className="flex flex-col overflow-hidden rounded-xl bg-card outline-none transition-colors hover:bg-tint-strong focus-visible:ring-2 focus-visible:ring-ring"
			href={`/contests/${contest.id}`}
		>
			<CardArt contest={contest} />
			<div className="flex flex-1 flex-col gap-2 p-4">
				<div className="flex flex-wrap items-center gap-2 text-muted-foreground text-xs">
					<Badge variant={open ? "default" : "secondary"}>
						{PHASE_LABEL[contest.phase]}
					</Badge>
					<RelativeTime date={at} prefix={prefix} />
				</div>
				<h2 className="break-words font-semibold text-base leading-tight">
					{contest.title}
				</h2>
				<p className="mt-auto text-muted-foreground text-sm">
					{CONTEST_TYPE_LABEL[contest.type]}
					{" · "}
					{countLabel(contest.entries, "entry", "entries")}
				</p>
				{author ? (
					<p className="truncate text-sm">
						<span className="text-muted-foreground">Won by </span>
						<PlayerName
							className="font-medium"
							nameColor={author.nameColor}
							steamId={author.steamId}
						>
							{author.name}
						</PlayerName>
					</p>
				) : null}
			</div>
		</Link>
	);
}
