"use client";

// The picture of a robot (#1303): its class as the game's own icon, on red
// for a giant the way the wave bar in TF2 shows it.

import { cn } from "@hype/ui/lib/utils";
import { BombIcon, BotIcon } from "lucide-react";

import type { RobotFace } from "@/lib/mvm/robots";
import type { FaceCount } from "@/lib/mvm/squad";

/** The icons are dark, so they stand on a light fill in both themes. */
const FILL = "bg-foreground/12 dark:bg-foreground/70";
const GIANT_FILL = "bg-destructive/35 dark:bg-destructive/80";

const SIZES = {
	lg: "size-12 rounded-xl",
	md: "size-9 rounded-lg",
	sm: "size-7 rounded-md",
} as const;

const pictureOf = (look: Exclude<RobotFace["look"], "buster" | "unknown">) =>
	look === "sentry"
		? "/hud/tf2/building-sentry-blu.webp"
		: `/hud/tf2/leaderboard/${look}.webp`;

function Picture({ look }: { look: RobotFace["look"] }) {
	if (look === "buster") {
		return <BombIcon className="size-3/5 text-black" />;
	}
	if (look === "unknown") {
		return <BotIcon className="size-3/5 text-black" />;
	}
	return (
		// biome-ignore lint/performance/noImgElement: a small fixed icon from public/, served as it is
		<img
			alt=""
			className="size-full object-contain p-0.5"
			decoding="async"
			draggable={false}
			height={64}
			loading="lazy"
			src={pictureOf(look)}
			width={64}
		/>
	);
}

/** Decoration: the robot's name stands beside it or on the button around it. */
export function RobotIcon({
	face,
	size = "md",
}: {
	face: Pick<RobotFace, "giant" | "look">;
	size?: keyof typeof SIZES;
}) {
	return (
		<span
			aria-hidden
			className={cn(
				"flex shrink-0 items-center justify-center overflow-hidden",
				SIZES[size],
				face.giant ? GIANT_FILL : FILL
			)}
		>
			<Picture look={face.look} />
		</span>
	);
}

const faceKey = ({ face }: FaceCount) => `${face.look}:${face.giant}`;

/** What a wave sends, as icons with how many of each. */
export function FaceTally({
	max,
	tally,
}: {
	/** Icons shown before the rest become a number. */
	max: number;
	tally: readonly FaceCount[];
}) {
	const more = tally.length - max;
	const shown = more > 0 ? tally.slice(0, max - 1) : tally;
	return (
		<span className="flex min-w-0 flex-wrap items-start gap-1">
			{shown.map((entry) => (
				<span
					className="grid justify-items-center gap-0.5"
					key={faceKey(entry)}
				>
					<RobotIcon face={entry.face} size="sm" />
					<span className="text-xs tabular-nums leading-none">
						<span className="sr-only">{entry.face.label} </span>
						{entry.count}
					</span>
				</span>
			))}
			{more > 0 ? (
				<span className="flex size-7 items-center justify-center rounded-md bg-tint-strong text-xs tabular-nums">
					+{more + 1}
				</span>
			) : null}
		</span>
	);
}
