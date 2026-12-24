"use client";

// TF2's paint cans for the cosmetic in the open slot: one swatch a can,
// and a bare one to take the paint off. A team paint's swatch is split in
// its RED and BLU colours, the side of the team shown first.

import type { TeamId } from "@hype/tf-stage";
import { cn } from "@hype/ui/lib/utils";
import { BanIcon } from "lucide-react";

import { PAINTS, type Paint, paintCan, paintCss, teamPaint } from "./paints";

const SWATCH =
	"size-8 shrink-0 rounded-full outline-none ring-offset-2 ring-offset-background transition-transform hover:scale-110 focus-visible:ring-3 focus-visible:ring-ring aria-pressed:ring-3 aria-pressed:ring-foreground";

/** A can's swatch: flat for a plain paint, split for a team paint. */
function swatch(can: Paint, team: TeamId): string {
	if (can.blu === undefined) {
		return paintCss(can.color);
	}
	const shown = paintCss(teamPaint(can.color, team));
	const other = paintCss(team === "blu" ? can.color : can.blu);
	return `linear-gradient(135deg, ${shown} 50%, ${other} 50%)`;
}

export function PaintRow({
	className,
	onPaint,
	paint,
	takes = true,
	team,
}: {
	className?: string;
	onPaint: (paint: number | undefined) => void;
	paint: number | undefined;
	/** False for an item TF2 has no painted look of. */
	takes?: boolean;
	/** The team shown, whose side of a team paint leads. */
	team: TeamId;
}) {
	const can = paintCan(paint);
	return (
		<section aria-label="Paint" className={cn("min-w-0", className)}>
			<p className="mb-2 text-sm">
				<span className="font-medium">Paint</span>
				<span className="ml-2 text-muted-foreground">
					{can?.name ?? "Not painted"}
					{can?.blu === undefined
						? null
						: `, team paint (${team === "blu" ? "BLU" : "RED"} side shown)`}
				</span>
			</p>
			{takes ? null : (
				<p className="mb-2 text-muted-foreground text-sm">
					TF2 has no paint for this item, so a colour may not show on it.
				</p>
			)}
			<div className="flex flex-wrap gap-2">
				<button
					aria-label="No paint"
					aria-pressed={paint === undefined}
					className={cn(
						SWATCH,
						"flex items-center justify-center bg-muted text-muted-foreground"
					)}
					onClick={() => onPaint(undefined)}
					title="No paint"
					type="button"
				>
					<BanIcon aria-hidden className="size-4" />
				</button>
				{PAINTS.map((entry) => {
					const name =
						entry.blu === undefined ? entry.name : `${entry.name} (team paint)`;
					return (
						<button
							aria-label={name}
							aria-pressed={entry === can}
							className={SWATCH}
							data-team-paint={entry.blu === undefined ? undefined : ""}
							key={entry.color}
							onClick={() => onPaint(entry.color)}
							style={{ background: swatch(entry, team) }}
							title={name}
							type="button"
						/>
					);
				})}
			</div>
		</section>
	);
}
