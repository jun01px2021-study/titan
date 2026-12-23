"use client";

// The spawn points most maps have as pictures with a plain word (#1618). The
// name the map gives them is in the tip; one nobody knows shows as it is.

import {
	ArrowDownIcon,
	ArrowLeftIcon,
	ArrowRightIcon,
	ArrowUpIcon,
	CornerUpRightIcon,
	type LucideIcon,
} from "lucide-react";
import type { ReactNode } from "react";

import { RobotIcon } from "./robot-face";

export interface ChipLook {
	/** The family its icon and colour come from. */
	group?: string;
	/** A picture of its own instead. */
	icon?: ReactNode;
	label: string;
	tip?: string;
}

const arrow = (Icon: LucideIcon) => (
	<span
		aria-hidden
		className="flex size-6 shrink-0 items-center justify-center rounded-md bg-teal-500/15 text-teal-700 dark:text-teal-300"
	>
		<Icon className="size-4" />
	</span>
);

const robot = (look: "sniper" | "spy") => (
	<RobotIcon face={{ giant: false, look }} size="sm" />
);

const POINTS: ReadonlyMap<string, ChipLook> = new Map<string, ChipLook>([
	["spawnbot", { group: "spawn", label: "Main" }],
	["spawnbot_left", { icon: arrow(ArrowLeftIcon), label: "Left" }],
	["spawnbot_right", { icon: arrow(ArrowRightIcon), label: "Right" }],
	["spawnbot_flank", { icon: arrow(CornerUpRightIcon), label: "Flank" }],
	["spawnbot_giant", { group: "giant", label: "Giants" }],
	["spawnbot_invasion", { group: "fight", label: "Invasion" }],
	["spawnbot_lower", { icon: arrow(ArrowDownIcon), label: "Lower" }],
	["spawnbot_upper", { icon: arrow(ArrowUpIcon), label: "Upper" }],
	["spawnbot_mission_sniper", { icon: robot("sniper"), label: "Snipers" }],
	["spawnbot_mission_spy", { icon: robot("spy"), label: "Spies" }],
	["spawnbot_mission_sentrybuster", { group: "bomb", label: "Sentry Busters" }],
]);

export function spawnPointLook(name: string): ChipLook {
	const look = POINTS.get(name.trim().toLowerCase());
	return look ? { ...look, tip: name } : { group: "map", label: name };
}
