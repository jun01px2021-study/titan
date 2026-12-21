"use client";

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
import dynamic from "next/dynamic";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useMemo, useRef, useState } from "react";

import { BadgeTrigger } from "@/components/badges/badge-trigger";
import type { BadgeWindowRequest } from "@/components/badges/badge-window-store";
import type { Medal } from "@/components/inventory/medals/medal-catalog";
import { MedalArt3D } from "@/components/inventory/medals/medal-model";
import { api } from "@/lib/api-client";
import { formatNumberFull } from "@/lib/format";

import {
	earnedShelves,
	type MedalShelf,
	profileMedalSources,
	SHELF_SHOWN,
	windowFamily,
} from "./profile-medals-model";

// The big view (ramka on a desktop, a half-screen sheet on a phone) loads
// when a medal is first opened.
const MedalViewer = dynamic(() =>
	import("@/components/inventory/medals/medal-viewer").then(
		(m) => m.MedalViewer
	)
);

/** A medal's picture on the card (px). */
const ART = 52;
/** Medals and seasons change slowly: a profile opened again reuses them. */
const STALE_MS = 5 * 60_000;
/** The open medal in the address (?medal=), so Back closes it. */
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

/** The address with `?medal=` set or removed, the rest kept. */
function hrefWith(id: string | null): string {
	const url = new URL(window.location.href);
	if (id) {
		url.searchParams.set(PARAM, id);
	} else {
		url.searchParams.delete(PARAM);
	}
	return `${url.pathname}${url.search}${url.hash}`;
}

/**
 * Profile column: every medal the player has earned, family by family (#769),
 * for any visitor. Career, season and rebirth medals open the badge window
 * (#773) on their family; the others open the medal big, a half-screen sheet
 * on a phone. The owner gets a link to every medal, earned or not. Draws
 * nothing until the medals are read, or when they can't be (private).
 */
export function ProfileMedalsCard({
	career,
	isOwner,
	name,
	rebirths,
	steamId,
}: {
	career: number;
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
	const shelves = useMemo(
		() =>
			ready
				? earnedShelves(
						profileMedalSources({
							levels: levels.data ?? null,
							medals: medals.data ?? null,
							now: new Date(),
							seasonList: overview.data?.items ?? [],
							seasons: seasons.data ?? null,
						})
					)
				: [],
		[ready, levels.data, medals.data, overview.data, seasons.data]
	);
	const params = useSearchParams();
	// Opening a medal adds a history entry, so Back closes it; one that was
	// in the address on arrival closes without leaving the page.
	const pushed = useRef<boolean>(false);
	const viewable = useMemo(
		() =>
			shelves.flatMap((s) => (windowFamily(s.family) === null ? s.medals : [])),
		[shelves]
	);
	const openId = params.get(PARAM);
	const open = viewable.find((m) => m.id === openId) ?? null;
	const [viewerUsed, setViewerUsed] = useState(false);
	if (open && !viewerUsed) {
		setViewerUsed(true);
	}

	if (shelves.length === 0) {
		return null;
	}
	const earned = shelves.reduce((n, s) => n + s.medals.length, 0);
	const request: Omit<BadgeWindowRequest, "family"> = {
		career: levels.data?.career ?? career,
		name,
		rebirths: levels.data?.rebirths ?? rebirths,
		season: levels.data?.season,
		steamId,
	};
	const select = (m: Medal) =>
		window.history.replaceState(window.history.state, "", hrefWith(m.id));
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
				{shelves.map((s) => (
					<Shelf
						key={s.title}
						onOpen={(m) => {
							pushed.current = true;
							window.history.pushState(null, "", hrefWith(m.id));
						}}
						request={request}
						shelf={s}
					/>
				))}
			</CardContent>
			{viewerUsed ? (
				<MedalViewer
					medal={open}
					medals={viewable}
					onClose={() => {
						if (pushed.current) {
							pushed.current = false;
							window.history.back();
						} else {
							window.history.replaceState(
								window.history.state,
								"",
								hrefWith(null)
							);
						}
					}}
					onSelect={select}
				/>
			) : null}
		</Card>
	);
}

function Shelf({
	onOpen,
	request,
	shelf,
}: {
	onOpen: (medal: Medal) => void;
	request: Omit<BadgeWindowRequest, "family">;
	shelf: MedalShelf;
}) {
	const [all, setAll] = useState(false);
	const id = `profile-medals-${shelf.title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
	const more = shelf.medals.length - SHELF_SHOWN;
	const shown = all ? shelf.medals : shelf.medals.slice(0, SHELF_SHOWN);
	const family = windowFamily(shelf.family);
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
				{shown.map((m) => (
					<li className="flex" key={m.id} title={m.detail ?? m.name}>
						{family ? (
							<BadgeTrigger
								className="flex w-full"
								request={{ ...request, family }}
							>
								<MedalFace medal={m} />
							</BadgeTrigger>
						) : (
							<button
								aria-haspopup="dialog"
								className="flex w-full rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring"
								onClick={() => onOpen(m)}
								type="button"
							>
								<MedalFace medal={m} />
							</button>
						)}
					</li>
				))}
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
