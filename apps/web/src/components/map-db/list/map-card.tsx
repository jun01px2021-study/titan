import type { MapListItem, MapSummary } from "@hype/contracts/maps";
import { cn } from "@hype/ui/lib/utils";
import { ClockIcon, RepeatIcon } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";

import { Num } from "@/components/core/num";

import { creatorsLine, formatHours, playersNowLabel } from "../shared/format";
import { MapCover } from "../shared/map-cover";
import { RatingLine } from "../shared/stars";

export const mapHref = (name: string) =>
	`/maps/${encodeURIComponent(name)}` as Route;

/** "12" with a live dot, on the picture; reads "12 players playing now". */
export function PlayersNowChip({
	players,
	className,
}: {
	players: number;
	className?: string;
}) {
	return (
		<span
			className={cn(
				"inline-flex h-5 items-center gap-1.5 rounded-md bg-background/90 px-1.5 font-semibold text-[11px] text-foreground tabular-nums leading-none shadow-sm",
				className
			)}
			title={playersNowLabel(players)}
		>
			<span
				aria-hidden="true"
				className="size-1.5 shrink-0 rounded-full bg-success"
			/>
			<span aria-hidden="true">
				<Num value={players} />
			</span>
			<span className="sr-only">{playersNowLabel(players)}</span>
		</span>
	);
}

/** "In rotation" on the picture: listed servers have the map in their pool. */
export function InRotationChip({
	servers,
	className,
}: {
	servers: number;
	className?: string;
}) {
	const label = `In rotation on ${servers} ${servers === 1 ? "server" : "servers"}`;
	return (
		<span
			className={cn(
				"inline-flex h-5 items-center gap-1 rounded-md bg-background/90 px-1.5 font-semibold text-[11px] text-foreground leading-none shadow-sm",
				className
			)}
			title={label}
		>
			<RepeatIcon aria-hidden="true" className="size-3 shrink-0" />
			<span aria-hidden="true">In rotation</span>
			<span className="sr-only">{label}</span>
		</span>
	);
}

/** The map of the week comes without its versions. */
type CardMap = MapSummary & Partial<Pick<MapListItem, "versions">>;

/** Old versions named on a card; the map's page has them all. */
const OLD_SHOWN = 3;

/** "Old versions: rc1, b4": each opens its own page, over the card's link. */
function OldVersions({ map }: { map: CardMap }) {
	const old = (map.versions ?? []).filter(({ state }) => state === "old");
	if (old.length === 0) {
		return null;
	}
	const more = old.length - OLD_SHOWN;
	return (
		<p className="flex flex-wrap items-center gap-x-2 text-muted-foreground text-xs">
			<span>{old.length === 1 ? "Old version:" : "Old versions:"}</span>
			{old.slice(0, OLD_SHOWN).map(({ name, version }) => (
				<Link
					className="relative z-10 inline-flex min-h-6 min-w-0 max-w-full items-center underline underline-offset-4 hover:text-foreground"
					href={mapHref(name)}
					key={name}
					title={name}
				>
					<span className="truncate">{version || name}</span>
				</Link>
			))}
			{more > 0 ? <span>+{more}</span> : null}
		</p>
	);
}

/**
 * One map on the wall: the cover picture is most of the card, then the
 * title in the display face, rating, hours played in the last 30 days and
 * the creators. The title link stretches over the whole card.
 */
export function MapCard({
	map,
	eager = false,
}: {
	map: CardMap;
	eager?: boolean;
}) {
	const creators = creatorsLine(map.creators.map((c) => c.name));
	const hours = formatHours(map.last30.secondsPlayed);
	return (
		<article className="group relative flex flex-col overflow-hidden rounded-xl bg-card transition-colors hover:bg-tint-strong has-[a:focus-visible]:ring-2 has-[a:focus-visible]:ring-ring">
			<MapCover
				className="aspect-[16/10]"
				eager={eager}
				mode={map.mode}
				shot={map.cover}
				title={map.title}
			>
				{map.rotationServers > 0 ? (
					<InRotationChip
						className="absolute bottom-2 left-2"
						servers={map.rotationServers}
					/>
				) : null}
				{map.playersNow > 0 ? (
					<PlayersNowChip
						className="absolute top-2 right-2"
						players={map.playersNow}
					/>
				) : null}
			</MapCover>
			<div className="flex flex-1 flex-col gap-1.5 p-3">
				<div className="min-w-0">
					<h3 className="truncate font-display font-extrabold text-[15px] uppercase leading-tight sm:text-lg">
						<Link
							className="outline-none after:absolute after:inset-0 focus-visible:underline"
							href={mapHref(map.name)}
						>
							{map.title}
						</Link>
					</h3>
					{map.title.toLowerCase() === map.name.toLowerCase() ? null : (
						<p className="truncate text-muted-foreground text-xs">{map.name}</p>
					)}
					<OldVersions map={map} />
				</div>
				<RatingLine rating={map.rating} />
				<p
					className="flex min-w-0 items-center gap-1 text-muted-foreground text-xs"
					title={`${formatHours(map.last30.secondsPlayed, { long: true })} played in the last 30 days`}
				>
					<ClockIcon aria-hidden="true" className="size-3.5 shrink-0" />
					<span className="font-medium text-foreground tabular-nums">
						{hours}
					</span>
					<span className="truncate">in 30 days</span>
				</p>
				{creators ? (
					<p className="mt-auto truncate pt-0.5 text-muted-foreground text-xs">
						{creators}
					</p>
				) : null}
			</div>
		</article>
	);
}
