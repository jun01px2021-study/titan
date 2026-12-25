"use client";

import { type ReactNode, useLayoutEffect, useRef, useState } from "react";

import {
	LevelBadge,
	type LevelKind,
} from "@/components/progression/level-badge";
import { RebirthBadgeArt } from "@/components/rebirth/rebirth-badge-art";
import {
	type SeasonLook,
	seasonColor,
	seasonDay,
	seasonTitle,
	seasonYear,
} from "@/components/seasons/season-look";
import { MonthEmblem } from "@/components/seasons/season-rank-art";
import {
	RANK_METAL_LOOKS,
	rankLook,
	SeasonRankBadge,
	type SeasonRankBadgeSize,
} from "@/components/seasons/season-rank-badge";
import { seasonTheme } from "@/components/seasons/season-theme";

import { Badge3D, type Badge3DFace, emblemMarkup } from "./badge-3d";
import {
	levelBadgeKey,
	rebirthBadgeKey,
	seasonRankBadgeKey,
} from "./badge-keys";

/*
 * The site's badges in 3D (titan#450): each takes the props of its 2D badge,
 * draws that badge first (and keeps it when 3D can't be drawn), and lays the
 * model over it. Use them where a badge shows large (40 px and up); small
 * badges in rows and chips stay 2D. The web-only medals (season-end, legacy)
 * are in apps/web's badges-3d/medal-3d.tsx.
 */

/** How a 3D badge moves: `calm` for grids, `interactive` for a full view. */
export interface Badge3DMotion {
	calm?: boolean;
	className?: string;
	interactive?: boolean;
}

/** The running season's colour, read where the badge is (level-badges.css). */
const LEVEL_SEASON = "var(--level-season-a)";

/** The colour a past season's medal keeps; none for a Christmas one (green). */
export const medalSeasonColor = (season: SeasonLook | null | undefined) =>
	season && season.number > 0 && seasonTheme(season).motif !== "xmas"
		? seasonColor(season)
		: null;

export const isXmas = (season: SeasonLook | null | undefined) =>
	Boolean(season && season.number > 0 && seasonTheme(season).motif === "xmas");

/** A career, season, battle pass or collector badge in 3D (LevelBadge). */
export function LevelBadge3D({
	calm,
	className,
	complete = false,
	fallbackClassName,
	interactive,
	kind,
	level,
	showNumber,
	size = 40,
}: Badge3DMotion & {
	complete?: boolean;
	/** On the 2D badge only (the greyed look of a badge not earned). */
	fallbackClassName?: string;
	kind: LevelKind;
	level: number;
	showNumber?: boolean;
	size?: number;
}) {
	const numbered = showNumber ?? size >= 28;
	return (
		<Badge3D
			badgeKey={levelBadgeKey(kind, level, { complete, showNumber: numbered })}
			calm={calm}
			className={className}
			fallback={
				<LevelBadge
					className={fallbackClassName}
					complete={complete}
					kind={kind}
					level={level}
					showNumber={numbered}
					size={size}
				/>
			}
			interactive={interactive}
			number={numbered ? level : null}
			seasonColor={LEVEL_SEASON}
		/>
	);
}

/** A rebirth badge in 3D; a count with no badge of its own stays 2D. */
export function RebirthBadge3D({
	calm,
	className,
	earned = true,
	interactive,
	rebirths,
	size = 56,
}: Badge3DMotion & { earned?: boolean; rebirths: number; size?: number }) {
	return (
		<Badge3D
			badgeKey={rebirthBadgeKey(rebirths)}
			calm={calm}
			className={className}
			fallback={
				<RebirthBadgeArt earned={earned} rebirths={rebirths} size={size} />
			}
			interactive={interactive}
		/>
	);
}

/**
 * The month emblem's SVG markup, for the 3D medal's face: drawn once in a
 * hidden <svg> (MonthEmblem is React) and read back.
 */
function useEmblemMarkup(month: number, ink: string) {
	const ref = useRef<SVGGElement>(null);
	const [markup, setMarkup] = useState<string | null>(null);
	// biome-ignore lint/correctness/useExhaustiveDependencies: the hidden emblem redraws for a new month or ink, so its markup is read again.
	useLayoutEffect(() => {
		const inner = ref.current?.innerHTML;
		setMarkup(inner ? emblemMarkup(inner) : null);
	}, [month, ink]);
	const holder: ReactNode = (
		<svg aria-hidden className="hidden" height={0} width={0}>
			<g ref={ref}>
				<MonthEmblem ink={ink} month={month} />
			</g>
		</svg>
	);
	return { holder, markup };
}

/** "DECEMBER 2026" over a rank medal's face, as the 2D medal writes it. */
function ringTop(season: SeasonLook): string {
	const title = seasonTitle(season);
	const year = seasonYear(season);
	return (
		year && !title.includes(year) ? `${title} ${year}` : title
	).toUpperCase();
}

/** A season rank medal (the exact final place) in 3D. */
export function SeasonRankBadge3D({
	calm,
	className,
	interactive,
	rank,
	season,
	size = "md",
}: Badge3DMotion & {
	rank: number;
	season: SeasonLook;
	size?: SeasonRankBadgeSize;
}) {
	const metal = RANK_METAL_LOOKS[rankLook(rank).metal];
	const month = seasonDay(season).getUTCMonth();
	const { holder, markup } = useEmblemMarkup(month, metal.ink);
	const small = size === "sm";
	const face: Badge3DFace = {
		bottom: `SEASON ${season.number}`,
		emblem: markup ?? undefined,
		hi: metal.hi,
		ink: metal.ink,
		place: `#${rank}`,
		small,
		top: ringTop(season),
	};
	return (
		<>
			{holder}
			<Badge3D
				badgeKey={seasonRankBadgeKey(rank, isXmas(season))}
				calm={calm}
				className={className}
				face={face}
				fallback={<SeasonRankBadge rank={rank} season={season} size={size} />}
				interactive={interactive}
				seasonColor={medalSeasonColor(season)}
			/>
		</>
	);
}
