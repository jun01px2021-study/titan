"use client";

import type { Legend } from "@hype/contracts/legends-hunt";
import { cn } from "@hype/ui/lib/utils";

import { legendPicture } from "@/components/legends/legend-picture";
import type { StageState } from "@/components/legends/legends-stage";
import { useT } from "@/i18n/provider";

import { WidgetStatus } from "../widget-card";

/** "Target · Last stand" or "Up next", on a dark pill over the art. */
function LegendChip({ legend, state }: { legend: Legend; state: StageState }) {
	const t = useT();
	const awake = state === "target";
	const phase = awake ? legend.fight?.phaseLabel : null;
	return (
		<span className="inline-flex items-center gap-1.5 rounded-full bg-black/55 px-2 py-1 text-white">
			{awake ? (
				<WidgetStatus tone="live">{t("Target")}</WidgetStatus>
			) : (
				<span className="inline-flex h-4 items-center rounded-full bg-white/15 px-1.5 font-semibold text-[10px] uppercase leading-none tracking-wider">
					{t("Up next")}
				</span>
			)}
			{phase ? (
				<span className="font-semibold text-xs leading-none">{phase}</span>
			) : null}
		</span>
	);
}

/**
 * The Legend Hunt card's picture for a legend the seven's 3D stage does not
 * know (legends-seven-data.ts): its own art as a header band, the chip over
 * its bottom left. Taller in the phone feed; grey while the legend sleeps.
 */
export function LegendBand({
	legend,
	state,
}: {
	legend: Legend;
	state: StageState;
}) {
	const awake = state === "target";
	const src = legendPicture(legend);
	const chip = <LegendChip legend={legend} state={state} />;
	if (!src) {
		return <div>{chip}</div>;
	}
	return (
		<div className="relative">
			{/* biome-ignore lint/performance/noImgElement: art from the API, any host */}
			<img
				alt=""
				className={cn(
					"h-36 w-full rounded-2xl bg-foreground/[0.06] object-cover object-[50%_20%] md:h-28",
					!awake && "opacity-70 grayscale"
				)}
				decoding="async"
				height={224}
				src={src}
				width={640}
			/>
			<span className="absolute bottom-2 left-2">{chip}</span>
		</div>
	);
}
