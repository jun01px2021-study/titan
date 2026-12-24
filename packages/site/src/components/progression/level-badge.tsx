"use client";

import { cn } from "@hype/ui/lib/utils";
import { type ReactNode, useId } from "react";
import { LevelNum } from "@/components/core/num";

import { CareerShield, PrestigeMedal } from "./level-badge-career";
import { CollectorCards, CollectorGem } from "./level-badge-collector";
import {
	type CollectorKind,
	careerLabel,
	careerRank,
	collectorLabel,
	seasonLabel,
} from "./level-badge-model";
import { PassTicket, passLabel } from "./level-badge-pass";
import { SeasonCard } from "./level-badge-season";

/*
 * Our own level badges (level-badges.css for colours that follow the season
 * and the slow drift of the top rims).
 *
 *  - Career, grades: a shield in the grade's colour. Tiers II to VIII grow
 *    wings (one pair per two tiers), carry the tier numeral on a ribbon, and
 *    tier VIII wears a small crown.
 *  - Career, prestige: a starburst medal in the metal, its stars on the disc.
 *    The very top step (Diamond, five stars) has a rim in the 2026 colours.
 *  - Season: a rounded card in the season's colours. Its rim turns bronze,
 *    silver and gold at the milestones and the 2026 colours from level 50;
 *    season prestige stars sit along its foot.
 *
 * Every badge shares one box, so career and season badges line up. The
 * number is in the display font; a chip (LevelChip) puts it beside a small
 * badge where the badge is too small to hold it.
 */

const VIEW_BOX = "-8 -6 64 62";

export type LevelKind = "career" | "season" | "pass" | CollectorKind;

export function badgeLabel(
	kind: LevelKind,
	n: number,
	complete: boolean
): string {
	if (kind === "career") {
		return careerLabel(n);
	}
	if (kind === "season") {
		return seasonLabel(n);
	}
	if (kind === "pass") {
		return passLabel(n);
	}
	return `${collectorLabel(kind, n)}${complete ? ", Completionist" : ""}`;
}

/** One level badge. `size` is its height in px. */
export function LevelBadge({
	kind,
	level,
	size = 40,
	showNumber = size >= 28,
	complete = false,
	className,
}: {
	kind: LevelKind;
	level: number;
	size?: number;
	/** The number inside the badge; off by default below 28 px. */
	showNumber?: boolean;
	/** Collector badges: everything collected (a rim in the 2026 colours). */
	complete?: boolean;
	className?: string;
}) {
	const id = `lb${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
	const n = Number.isFinite(level) ? Math.max(1, Math.floor(level)) : 1;
	const label = badgeLabel(kind, n, complete);
	let art: ReactNode;
	if (kind === "season") {
		art = <SeasonCard id={id} level={n} showNumber={showNumber} />;
	} else if (kind === "pass") {
		art = <PassTicket id={id} level={n} showNumber={showNumber} />;
	} else if (kind === "items") {
		art = (
			<CollectorGem
				complete={complete}
				id={id}
				level={n}
				showNumber={showNumber}
			/>
		);
	} else if (kind === "cards") {
		art = (
			<CollectorCards
				complete={complete}
				id={id}
				level={n}
				showNumber={showNumber}
			/>
		);
	} else {
		const rank = careerRank(n);
		art =
			rank.kind === "prestige" ? (
				<PrestigeMedal id={id} level={n} rank={rank} showNumber={showNumber} />
			) : (
				<CareerShield id={id} level={n} rank={rank} showNumber={showNumber} />
			);
	}
	return (
		<svg
			aria-label={label}
			className={cn(
				"level-badge inline-block shrink-0 overflow-visible drop-shadow-[0_1px_1px_rgb(0_0_0/0.25)]",
				className
			)}
			height={size}
			role="img"
			viewBox={VIEW_BOX}
			width={(size * 64) / 62}
			xmlns="http://www.w3.org/2000/svg"
		>
			<title>{label}</title>
			{art}
		</svg>
	);
}

/** A small badge with the number beside it, for chat, lists and rows. */
export function LevelChip({
	kind = "career",
	level,
	complete,
	className,
}: {
	kind?: LevelKind;
	level: number;
	complete?: boolean;
	className?: string;
}) {
	return (
		<span
			className={cn(
				"inline-flex items-center gap-1 font-semibold text-muted-foreground text-xs tabular-nums leading-none",
				className
			)}
		>
			<LevelBadge
				complete={complete}
				kind={kind}
				level={level}
				showNumber={false}
				size={16}
			/>
			<span aria-hidden>
				<LevelNum value={Math.max(1, Math.floor(level) || 1)} />
			</span>
		</span>
	);
}
