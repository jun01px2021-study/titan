"use client";

// What ready-made robots and Valve's are picked from (#1436, #1618): a tile
// for each, in sections.

import type { ReactNode } from "react";

import type { RobotFace } from "@/lib/mvm/robots";
import { RobotIcon } from "./robot-face";

const MAX_ICONS = 4;

export function Section({
	children,
	title,
}: {
	children: ReactNode;
	title: string;
}) {
	return (
		<section className="grid gap-2">
			<h3 className="font-semibold text-sm">{title}</h3>
			<div className="grid grid-cols-3 gap-2 sm:grid-cols-5">{children}</div>
		</section>
	);
}

/** The robot grid's tile, for one robot or a squad of several. */
export function PresetTile({
	faces,
	label,
	note,
	onPick,
}: {
	faces: readonly RobotFace[];
	label: string;
	note?: string;
	onPick: () => void;
}) {
	const more = faces.length - MAX_ICONS;
	const shown = (more > 0 ? faces.slice(0, MAX_ICONS - 1) : faces).map(
		(face, place) => ({ face, key: `${place}:${face.look}` })
	);
	return (
		<button
			className="flex min-w-0 flex-col items-center gap-2 rounded-xl bg-tint p-2.5 text-center text-xs transition-colors hover:bg-tint-strong focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring"
			onClick={onPick}
			title={faces.map((face) => face.label).join(", ")}
			type="button"
		>
			<span className="flex min-h-12 flex-wrap content-center justify-center gap-1">
				{shown.map(({ face, key }) => (
					<RobotIcon
						face={face}
						key={key}
						size={faces.length === 1 ? "lg" : "sm"}
					/>
				))}
				{more > 0 ? (
					<span className="flex size-7 items-center justify-center rounded-md bg-tint-strong tabular-nums">
						+{more + 1}
					</span>
				) : null}
			</span>
			<span className="line-clamp-2 min-w-0 max-w-full break-words font-medium">
				{label}
			</span>
			{note ? (
				<span className="text-muted-foreground tabular-nums">{note}</span>
			) : null}
		</button>
	);
}
