"use client";

import { Badge } from "@hype/ui/components/badge";
import {
	Card,
	CardContent,
	CardHeader,
	CardTitle,
} from "@hype/ui/components/card";
import {
	Empty,
	EmptyDescription,
	EmptyHeader,
	EmptyTitle,
} from "@hype/ui/components/empty";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@hype/ui/components/table";
import {
	Tooltip,
	TooltipContent,
	TooltipTrigger,
} from "@hype/ui/components/tooltip";
import { cn } from "@hype/ui/lib/utils";
import { useQuery } from "@tanstack/react-query";
import {
	BotIcon,
	CircleDashedIcon,
	EyeIcon,
	FlameIcon,
	LockIcon,
	type LucideIcon,
	MapPinIcon,
	ShieldIcon,
	SparklesIcon,
	StarIcon,
	ZapIcon,
} from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { type ReactNode, useEffect } from "react";

import { ClassIcon } from "@/components/core/class-icon";
import { Flag } from "@/components/core/flag";
import { LiveStatus } from "@/components/live/live-status";
import { RelativeTime } from "@/components/site/relative-time";
import { PlayerLink } from "@/components/social/profile-hover";
import { api } from "@/lib/api-client";
import { isTfClass } from "@/lib/class-avatar";
import { serverBrowserKey } from "@/lib/live/query-keys";
import { livePoll } from "@/lib/query-policy";
import { steamConnectUrl } from "@/lib/steam-connect";
import { PlayerFace } from "./player-faces";
import { mapHref } from "./rotation-model";
import { ConnectButton, CopyAddressButton } from "./server-actions";
import { ServerInfoButton } from "./server-info";
import type {
	BrowserResponse,
	BrowserSection,
	LivePlayer,
	RegionAggregate,
	ServerView,
} from "./types";
import { REGIONS, titleCase } from "./utils";

const SECTION_ICONS: Record<string, LucideIcon> = {
	dailyraid: ZapIcon,
	featured: StarIcon,
	full: FlameIcon,
	highperformance: SparklesIcon,
	lfp: CircleDashedIcon,
	machineattacks: BotIcon,
	mvm: ShieldIcon,
	new: MapPinIcon,
};

const CONNECT_RE = /^[\w.-]+:\d{1,5}$/u;

/**
 * Live server browser: updated by live hints (`servers`); polls every 5 s
 * while the live stream is down (legacy refreshed api/servers.html every
 * 5000 ms).
 */
export function ServerBrowser({
	initial,
	region,
	connect,
}: {
	initial: BrowserResponse | null;
	region: string;
	connect?: string;
}) {
	const { data, isError, dataUpdatedAt } = useQuery({
		initialData: initial ?? undefined,
		queryFn: () =>
			api.get<BrowserResponse>("/api/servers", region ? { region } : undefined),
		queryKey: serverBrowserKey(region),
		refetchInterval: livePoll(5000),
		retry: false,
		refetchIntervalInBackground: false,
	});

	// Discord seed links: /servers?connect=<host:port> opens Steam.
	useEffect(() => {
		if (connect && CONNECT_RE.test(connect)) {
			window.location.href = steamConnectUrl(connect);
		}
	}, [connect]);

	if (!data) {
		return isError ? (
			<Empty className="border border-dashed">
				<EmptyHeader>
					<EmptyTitle>Server list unavailable</EmptyTitle>
					<EmptyDescription>Retrying in a few seconds…</EmptyDescription>
				</EmptyHeader>
			</Empty>
		) : null;
	}

	const byId = new Map(data.servers.map((s) => [s.serverId, s]));

	return (
		<div className="space-y-4">
			<RegionCards active={region} regions={data.regions} />
			{data.dailyRaid ? (
				<div className="flex flex-wrap items-center gap-2 rounded-lg bg-tint px-3 py-2 text-sm">
					<ZapIcon className="size-4" />
					<span>
						Play on servers running{" "}
						<span className="font-medium">{data.dailyRaid.gamemode}</span> for
						2X gems and 2X experience points!
					</span>
					<Link
						className="ml-auto text-muted-foreground text-xs underline-offset-4 hover:underline"
						href={data.dailyRaid.href as Route}
					>
						{data.dailyRaid.postId ? "Daily raid post" : "Daily raids"}
					</Link>
				</div>
			) : null}
			{data.sections.length === 0 ? (
				<Empty className="border border-dashed">
					<EmptyHeader>
						<EmptyTitle>No servers online</EmptyTitle>
						<EmptyDescription>
							No game server has sent a heartbeat in the last 3 minutes.
						</EmptyDescription>
					</EmptyHeader>
				</Empty>
			) : (
				data.sections.map((section) => (
					<ServerSection
						key={section.key}
						section={section}
						servers={section.serverIds
							.map((id) => byId.get(id))
							.filter((s): s is ServerView => Boolean(s))}
					/>
				))
			)}
			<p className="flex items-center justify-center gap-1.5 text-center text-muted-foreground text-xs">
				<LiveStatus pollingText="Refreshed every 5 seconds" /> · updated{" "}
				<RelativeTime date={dataUpdatedAt || data.updatedAt} />
			</p>
		</div>
	);
}

function RegionCards({
	regions,
	active,
}: {
	regions: RegionAggregate[];
	active: string;
}) {
	const byRegion = new Map(regions.map((r) => [r.region, r]));
	const cards = REGIONS.filter(
		(r) =>
			r.id === "ALL" ||
			["SEA", "EU", "US"].includes(r.id) ||
			(byRegion.get(r.id)?.servers ?? 0) > 0
	);
	return (
		<div className="grid grid-cols-2 gap-2 md:grid-cols-4">
			{cards.map((r) => {
				const agg = byRegion.get(r.id);
				const isActive = active === r.slug;
				return (
					<Link
						className={cn(
							"group rounded-lg bg-tint p-3 transition-colors hover:bg-tint-strong",
							isActive && "bg-brand/15 hover:bg-brand/20"
						)}
						href={(r.slug ? `/servers/${r.slug}` : "/servers") as Route}
						key={r.id}
					>
						<div className="flex items-center justify-between text-sm">
							<span className="flex items-center gap-2 font-medium">
								<span aria-hidden="true">{r.flag}</span>
								{r.label}
							</span>
							<span className="font-mono text-muted-foreground text-xs tabular-nums">
								{agg ? `${agg.players}/${agg.slots}` : "-"}
							</span>
						</div>
						<div className="mt-2 h-1 overflow-hidden rounded-full bg-muted">
							<div
								className="h-full rounded-full bg-foreground transition-[width]"
								style={{ width: `${Math.min(100, agg?.width ?? 5)}%` }}
							/>
						</div>
					</Link>
				);
			})}
		</div>
	);
}

function ServerSection({
	section,
	servers,
}: {
	section: BrowserSection;
	servers: ServerView[];
}) {
	const Icon = SECTION_ICONS[section.key];
	return (
		<Card className="gap-0 py-0">
			<CardHeader className="py-3">
				<CardTitle className="flex items-center gap-2 text-sm">
					{Icon ? <Icon className="size-4 text-muted-foreground" /> : null}
					{section.title}
					<span className="font-normal text-muted-foreground text-xs">
						{servers.filter((s) => s.live).length} online
					</span>
				</CardTitle>
			</CardHeader>
			<CardContent className="px-0">
				<ServerTable servers={servers} />
			</CardContent>
		</Card>
	);
}

export function ServerTable({ servers }: { servers: ServerView[] }) {
	return (
		<Table>
			<TableHeader>
				<TableRow>
					<TableHead className="hidden w-24 pl-4 md:table-cell">
						Server
					</TableHead>
					<TableHead>Gamemode</TableHead>
					<TableHead>Map</TableHead>
					<TableHead className="hidden lg:table-cell">Mission</TableHead>
					<TableHead className="hidden md:table-cell">Wave</TableHead>
					<TableHead className="hidden xl:table-cell">Status</TableHead>
					<TableHead>Players</TableHead>
					<TableHead className="hidden md:table-cell" />
					<TableHead className="w-28 pr-4 text-right" />
				</TableRow>
			</TableHeader>
			<TableBody>
				{servers.map((s) => (
					<ServerRow key={s.serverId} server={s} />
				))}
			</TableBody>
		</Table>
	);
}

function ServerRow({ server }: { server: ServerView }) {
	const s = server.state;
	const dead = !s;
	const full = s ? s.players >= s.slots && s.slots > 0 : false;
	return (
		<TableRow className={cn(dead && "bg-muted/40 text-muted-foreground")}>
			<TableCell className="hidden pl-4 font-mono text-xs md:table-cell">
				<Flag className="mr-1.5" code={server.flagId || server.countryId} />
				{server.countryId} #{server.id}
			</TableCell>
			<TableCell className="max-w-64">
				<div className="flex items-center gap-1.5">
					{s?.locked ? (
						<Tooltip>
							<TooltipTrigger render={<span />}>
								<LockIcon className="size-3.5 text-warning" />
							</TooltipTrigger>
							<TooltipContent>
								This server is locked with a password
							</TooltipContent>
						</Tooltip>
					) : null}
					<Link
						className="truncate font-medium hover:underline"
						href={`/servers/${server.serverId}` as Route}
					>
						{s ? s.hostname : "-"}
					</Link>
					{server.dailyRaid ? (
						<Tooltip>
							<TooltipTrigger render={<span />}>
								<Badge variant="secondary">Daily raid</Badge>
							</TooltipTrigger>
							<TooltipContent>
								This server is running the daily raid gamemode! Play for DOUBLED
								gems and experience points!
							</TooltipContent>
						</Tooltip>
					) : null}
					{s?.seeding ? (
						<Tooltip>
							<TooltipTrigger render={<span />}>
								<Badge
									className={cn(s.players === 0 && "opacity-60")}
									variant="outline"
								>
									+50% XP
								</Badge>
							</TooltipTrigger>
							<TooltipContent>Seeding enabled (+50% XP)</TooltipContent>
						</Tooltip>
					) : null}
				</div>
				{/* A phone has no room for the faces' own column. */}
				<div className="md:hidden">
					<PlayerIcons className="mt-1.5" max={4} players={server.players} />
				</div>
			</TableCell>
			<TableCell className="whitespace-nowrap">
				{s ? (
					<Link className="hover:underline" href={mapHref(s.map)}>
						{s.mapName}
					</Link>
				) : (
					"-"
				)}
			</TableCell>
			<TableCell className="hidden lg:table-cell">
				{s?.mission ? s.missionName : "-"}
			</TableCell>
			<TableCell className="hidden font-mono text-xs tabular-nums md:table-cell">
				{s && (s.currentWave !== 0 || s.totalWaves !== 0)
					? `${s.currentWave} / ${s.totalWaves}`
					: "-"}
			</TableCell>
			<TableCell className="hidden text-muted-foreground text-xs xl:table-cell">
				{s?.status || "-"}
			</TableCell>
			<TableCell
				className={cn(
					"whitespace-nowrap font-mono text-xs tabular-nums",
					full && "font-semibold"
				)}
			>
				{s ? (
					<>
						{s.players}
						{s.connecting > 0 ? (
							<span className="text-muted-foreground"> (+{s.connecting})</span>
						) : null}{" "}
						/ {s.slots}
					</>
				) : (
					"0 / 0"
				)}
			</TableCell>
			<TableCell className="hidden md:table-cell">
				<PlayerIcons max={6} players={server.players} />
			</TableCell>
			<TableCell className="pr-4">
				<div className="flex items-center justify-end gap-1">
					<ConnectButton
						href={server.connectUrl}
						label={server.alias || server.address}
					/>
					<CopyAddressButton address={server.address} />
					<ServerInfoButton server={server} />
				</div>
			</TableCell>
		</TableRow>
	);
}

/** What a player is doing on the server: watching or a class; null while they pick one. */
function doing(player: LivePlayer): { icon: ReactNode; says: string } | null {
	if (player.team === "spectator") {
		return { icon: <EyeIcon className="size-2.5" />, says: "spectating" };
	}
	return isTfClass(player.className)
		? {
				icon: <ClassIcon className="size-3.5" tfClass={player.className} />,
				says: titleCase(player.className),
			}
		: null;
}

/**
 * The people on a server, on one line: their pictures in their team's ring,
 * each with a small mark of their class, the rest folded into "+N".
 */
function PlayerIcons({
	className,
	max,
	players,
}: {
	className?: string;
	max: number;
	players: LivePlayer[];
}) {
	if (players.length === 0) {
		return null;
	}
	const more = players.length - max;
	return (
		<div className={cn("flex items-center gap-2.5 pr-1.5 pb-1", className)}>
			{players.slice(0, max).map((p) => {
				const mark = doing(p);
				return (
					<PlayerLink
						aria-label={mark ? `${p.name}, ${mark.says}` : p.name}
						className="relative inline-flex shrink-0 rounded-full"
						key={p.steamId}
						steamId={p.steamId}
					>
						<PlayerFace player={p} size="sm" />
						{mark ? (
							<span className="absolute -right-1.5 -bottom-1.5 grid size-4 place-items-center rounded-full bg-card text-muted-foreground">
								{mark.icon}
							</span>
						) : null}
					</PlayerLink>
				);
			})}
			{more > 0 ? (
				<span className="text-muted-foreground text-xs tabular-nums">
					+{more}
				</span>
			) : null}
		</div>
	);
}
