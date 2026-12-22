"use client";

import type { AdminBadge } from "@hype/contracts/admin-xp";
import type { ContributorLevel } from "@hype/contracts/contributor-levels";
import type { DonorLevel } from "@hype/contracts/donor-levels";
import type { PlayerMedals } from "@hype/contracts/medal-progress";
import type { PlayerLevelsResponse } from "@hype/contracts/player-levels";
import type {
	PlayerSeasonsResponse,
	SeasonsResponse,
} from "@hype/contracts/progression";
import {
	Card,
	CardAction,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@hype/ui/components/card";
import { useQuery } from "@tanstack/react-query";
import type { Route } from "next";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";

import { teamXpSources } from "@/components/admin-xp/profile-xp-sources";
import { BadgeTrigger } from "@/components/badges/badge-trigger";
import {
	type BadgeSheetRequest,
	openBadgeWindow,
} from "@/components/badges/badge-window-store";
import type {
	Medal,
	MedalSources,
} from "@/components/inventory/medals/medal-catalog";
import { MedalArt3D } from "@/components/inventory/medals/medal-model";
import { api } from "@/lib/api-client";
import { formatNumberFull } from "@/lib/format";

import { medalRequest } from "./profile-medal-sheet";
import {
	earnedShelves,
	type MedalShelf,
	profileMedalSources,
	SHELF_SHOWN,
} from "./profile-medals-model";
import {
	StaffLevelShelfView,
	type StaffShelf,
	shelfCount,
} from "./profile-medals-staff";

/** A medal's picture on the card (px). */
const ART = 52;
/** Medals and seasons change slowly: a profile opened again reuses them. */
const STALE_MS = 5 * 60_000;
/** A link to one medal (?medal=) opens the badge window on it. */
const PARAM = "medal";

const enc = encodeURIComponent;

/** One read, shared by key with the other cards that make it. */
function useRead<T>(key: readonly unknown[], path: string, enabled = true) {
	return useQuery({
		enabled,
		queryFn: () => api.get<T>(path),
		queryKey: key,
		retry: false,
		staleTime: STALE_MS,
	});
}

/** Takes `?medal=` out of the address, the rest kept. */
function clearParam() {
	const url = new URL(window.location.href);
	url.searchParams.delete(PARAM);
	window.history.replaceState(
		window.history.state,
		"",
		`${url.pathname}${url.search}${url.hash}`
	);
}

/**
 * Profile column: every medal the player has earned, family by family (#769),
 * for any visitor. The level badges of a staff member's Team level and the
 * contributor and donor levels (#1240) lead the card, every one reached. Any
 * of them opens the badge window (#1430): the medal large, how to earn it,
 * the progress and every medal of its family. The owner gets a link to every
 * medal, earned or not. Draws nothing until the medals are read, or when they
 * can't be (private).
 */
export function ProfileMedalsCard({
	adminBadge = null,
	career,
	contributorLevel = null,
	donorLevel = null,
	isOwner,
	name,
	rebirths,
	steamId,
}: {
	/** A staff member's Team level (rank, level, XP), null for players. */
	adminBadge?: AdminBadge | null;
	career: number;
	/** A contributor's level from GitHub work, null when none or hidden. */
	contributorLevel?: ContributorLevel | null;
	/** A donor's level, never the total; null when none. */
	donorLevel?: DonorLevel | null;
	isOwner: boolean;
	name: string;
	rebirths?: number;
	steamId: string;
}) {
	const medals = useRead<PlayerMedals>(
		["medals", "players", steamId],
		`/api/medals/players/${enc(steamId)}`
	);
	const levels = useRead<PlayerLevelsResponse>(
		["social", "profiles", steamId, "levels"],
		`/api/social/profiles/${enc(steamId)}/levels`
	);
	const seasons = useRead<PlayerSeasonsResponse>(
		["progression", "seasons", "players", steamId],
		`/api/progression/seasons/players/${enc(steamId)}`
	);
	const overview = useRead<SeasonsResponse>(
		["seasons", "overview"],
		"/api/progression/seasons"
	);
	const ready =
		medals.isSuccess &&
		!levels.isPending &&
		!seasons.isPending &&
		!overview.isPending;
	const sources = useMemo<MedalSources | null>(
		() =>
			ready
				? profileMedalSources({
						levels: levels.data ?? null,
						medals: medals.data ?? null,
						now: new Date(),
						seasonList: overview.data?.items ?? [],
						seasons: seasons.data ?? null,
					})
				: null,
		[ready, levels.data, medals.data, overview.data, seasons.data]
	);
	const shelves = useMemo(
		() => (sources ? earnedShelves(sources) : []),
		[sources]
	);
	const levelShelves = useMemo(() => {
		const list: StaffShelf[] = [];
		if (adminBadge) {
			list.push({
				extra: teamXpSources(adminBadge),
				source: { badge: adminBadge, kind: "team" },
			});
		}
		if (contributorLevel) {
			list.push({ source: { kind: "contributor", level: contributorLevel } });
		}
		if (donorLevel) {
			list.push({ source: { kind: "donor", level: donorLevel } });
		}
		return list;
	}, [adminBadge, contributorLevel, donorLevel]);
	const who = isOwner ? "You" : name;
	const requests = useMemo(() => {
		const map = new Map<string, BadgeSheetRequest>();
		if (sources) {
			const holder = { fallback: { career, rebirths }, sources, who };
			for (const { group, medals: own } of shelves) {
				for (const medal of own) {
					map.set(medal.id, medalRequest(group, medal, holder));
				}
			}
		}
		return map;
	}, [career, rebirths, shelves, sources, who]);
	const linked = requests.get(useSearchParams().get(PARAM) ?? "");
	useEffect(() => {
		if (linked && openBadgeWindow(linked)) {
			clearParam();
		}
	}, [linked]);

	if (!sources || shelves.length + levelShelves.length === 0) {
		return null;
	}
	const earned =
		shelves.reduce((n, s) => n + s.medals.length, 0) +
		levelShelves.reduce((n, s) => n + shelfCount(s), 0);
	return (
		<Card size="sm">
			<CardHeader>
				<CardTitle>Medals</CardTitle>
				<CardDescription>{formatNumberFull(earned)} earned</CardDescription>
				{isOwner ? (
					<CardAction>
						<Link
							className="font-semibold text-brand-text text-xs hover:underline"
							href={"/inventory/medals" as Route}
						>
							All medals
						</Link>
					</CardAction>
				) : null}
			</CardHeader>
			<CardContent className="space-y-4">
				{levelShelves.map((s) => (
					<StaffLevelShelfView key={s.source.kind} shelf={s} who={who} />
				))}
				{shelves.map((s) => (
					<Shelf key={s.title} requests={requests} shelf={s} />
				))}
			</CardContent>
		</Card>
	);
}

function Shelf({
	requests,
	shelf,
}: {
	/** What a press on each medal opens, by the medal's id. */
	requests: ReadonlyMap<string, BadgeSheetRequest>;
	shelf: MedalShelf;
}) {
	const [all, setAll] = useState(false);
	const id = `profile-medals-${shelf.title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
	const more = shelf.medals.length - SHELF_SHOWN;
	const shown = all ? shelf.medals : shelf.medals.slice(0, SHELF_SHOWN);
	return (
		<section aria-labelledby={id} className="space-y-1.5">
			<div className="flex items-baseline justify-between gap-2">
				<h3 className="font-semibold text-xs" id={id}>
					{shelf.title}
				</h3>
				<span className="text-muted-foreground text-xs tabular-nums">
					{formatNumberFull(shelf.medals.length)}
				</span>
			</div>
			<ul className="grid grid-cols-4 gap-1">
				{shown.map((m) => {
					const request = requests.get(m.id);
					return (
						<li className="flex min-w-0" key={m.id} title={m.detail ?? m.name}>
							{request ? (
								<BadgeTrigger className="flex w-full min-w-0" request={request}>
									<MedalFace medal={m} />
								</BadgeTrigger>
							) : (
								<MedalFace medal={m} />
							)}
						</li>
					);
				})}
			</ul>
			{more > 0 ? (
				<button
					aria-expanded={all}
					className="font-semibold text-brand-text text-xs hover:underline"
					onClick={() => setAll(!all)}
					type="button"
				>
					{all
						? "Show fewer"
						: `Show all ${formatNumberFull(shelf.medals.length)}`}
				</button>
			) : null}
		</section>
	);
}

function MedalFace({ medal }: { medal: Medal }) {
	return (
		<span className="flex w-full flex-col items-center gap-1 rounded-md px-0.5 py-1 text-center transition-colors hover:bg-muted/60">
			<MedalArt3D art={medal.art} calm size={ART} />
			<span className="line-clamp-2 text-[11px] text-muted-foreground leading-tight">
				{medal.name}
			</span>
		</span>
	);
}
