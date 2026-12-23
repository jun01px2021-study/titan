"use client";

import { cn } from "@hype/ui/lib/utils";

import { Badge3D } from "@/components/badges-3d/badge-3d";
import {
	TROPHY_COLOR,
	TROPHY_STILL,
	trophyKey,
	trophyStill,
} from "@/components/badges-3d/trophy-kit";

import { emblemSvg } from "../banner/emblem-svg";
import type { GuildFlag, TrophyKind } from "../types";

/** The still picture of a trophy's model, its parts in a neutral blue. */
export function TrophyStill({
	className,
	kind,
}: {
	className?: string;
	kind: TrophyKind;
}) {
	return (
		// biome-ignore lint/performance/noImgElement: a small static picture; next/image adds nothing here.
		<img
			alt=""
			aria-hidden="true"
			className={cn("h-14 w-12 object-contain", className)}
			decoding="async"
			draggable={false}
			height={TROPHY_STILL.h}
			loading="lazy"
			src={trophyStill(kind)}
			width={TROPHY_STILL.w}
		/>
	);
}

/**
 * A guild trophy in 3D (#1689), drawn like the medals: its still picture
 * first, then the model with the guild's name, emblem and week engraved on
 * its plate and its enamel in the guild's colour. It rests until the pointer
 * is on it; `interactive` (the full view) sways and turns under a drag.
 * Without a `flag` it is a trophy nobody has won yet: `title` is engraved.
 * Decoration: its caption names it.
 */
export function GuildTrophy({
	className,
	flag,
	interactive = false,
	kind,
	title = "",
	when,
}: {
	/** Sets the box; keep it 6 wide to 7 high (h-14 w-12). */
	className?: string;
	flag?: Pick<GuildFlag, "color" | "emblem" | "name"> | null;
	interactive?: boolean;
	kind: TrophyKind;
	title?: string;
	/** "Week 47 · 2026". */
	when: string;
}) {
	return (
		<Badge3D
			badgeKey={trophyKey(kind)}
			calm={!interactive}
			className={cn("h-14 w-12", className)}
			fallback={
				<TrophyStill className="absolute inset-0 size-full" kind={kind} />
			}
			fit={interactive ? 0.88 : 0.97}
			interactive={interactive}
			plaque={{
				emblem: emblemSvg(flag?.emblem ?? "star"),
				name: flag?.name ?? title,
				when,
			}}
			seasonColor={flag?.color ?? TROPHY_COLOR}
		/>
	);
}
