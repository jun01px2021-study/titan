"use client";

import { LEGEND_COUNT, type LegendsHunt } from "@hype/contracts/legends-hunt";
import { useQuery } from "@tanstack/react-query";
import type { Route } from "next";
import Link from "next/link";

import { LegendHealthBar } from "@/components/legends/legend-health-bar";
import { LegendsBanner } from "@/components/legends/legends-banner";
import { UPDATE_SLUG } from "@/components/legends/legends-data";
import { fightHeals, healTick } from "@/components/legends/legends-fight-heal";
import { LegendsHuntStage } from "@/components/legends/legends-hunt-card";
import { huntCardPick } from "@/components/legends/legends-hunt-card-pick";
import {
	LEGENDS_HUNT_PATH,
	legendsHuntFrom,
} from "@/components/legends/legends-hunt-gate";
import { LegendsRotation } from "@/components/legends/legends-rotation";
import { stageLegend } from "@/components/legends/legends-stage";
import { useT } from "@/i18n/provider";
import { api } from "@/lib/api-client";
import { HOME_WIDGET_TITLES } from "@/lib/home-widgets";
import { livePoll } from "@/lib/query-policy";
import { zonedFormat } from "@/lib/zone";

import { WidgetCard } from "../widget-card";
import { useWidgetSeed } from "../widget-seed";
import { LegendBand } from "./hunt-band";

/** The fight moves slowly: a new read every half minute is plenty. */
const REFRESH_MS = 30_000;

/** "Sat 20 Dec, 8:00 PM", in the player's own zone. */
const START = zonedFormat(undefined, {
	day: "numeric",
	hour: "numeric",
	minute: "2-digit",
	month: "short",
	weekday: "short",
});

/**
 * The Legend Hunt (#1198, the legend hunt card of #996 and the Boss fight
 * card of #861 in one): the legend on the stage as their own 3D merc with
 * the seven marks at their feet, how many are beaten, and the fight itself,
 * the target's one shared health pool live, the rotation's countdown and
 * order, or when the next one wakes; one button to the hunt. The poster of
 * the seven (the major update's strip) while no hunt is on or once all seven
 * are beaten. The hunt's own public read (GET /api/legends, through the gate
 * that closes it while the hunt is off), starting from the page's copy.
 */
export function HuntWidget() {
	const t = useT();
	const seed = useWidgetSeed();
	const { data } = useQuery({
		initialData: seed.hunt ?? undefined,
		queryFn: () => legendsHuntFrom((path) => api.get(path)),
		queryKey: ["legends", "hunt", LEGENDS_HUNT_PATH],
		refetchInterval: livePoll(REFRESH_MS),
		refetchIntervalInBackground: false,
	});
	const hunt: LegendsHunt | null = data ?? null;
	// The browser's clock: this widget draws in the browser only (registry).
	const now = Date.now();
	const pick =
		hunt && !hunt.allBeaten ? stageLegend(hunt.legends, new Date(now)) : null;
	if (!(hunt && pick)) {
		return <LegendsBanner compact hunt={hunt} nowMs={now} />;
	}
	const { legend, state } = pick;
	const awake = state === "target";
	const stage = huntCardPick(hunt, now);
	const beaten = hunt.legends.filter((l) => l.status === "beaten").length;
	// The newest heal as a green tick-up on the bar while it is fresh (#1002).
	const heal = awake
		? healTick(fightHeals(legend.fight), legend.health, legend.maxHealth, now)
		: null;
	const wakesAt = new Date(legend.wakesAt);
	// Only a real date: no "soon" stand-in.
	const wakes =
		state !== "next" || Number.isNaN(wakesAt.getTime()) ? null : wakesAt;
	return (
		<WidgetCard
			action={
				<span className="shrink-0 text-muted-foreground text-xs">
					{t("{beaten} of {count} beaten", { beaten, count: LEGEND_COUNT })}
				</span>
			}
			title={t(HOME_WIDGET_TITLES.hunt)}
		>
			{stage ? (
				<LegendsHuntStage pick={stage} />
			) : (
				<LegendBand legend={legend} state={state} />
			)}
			<div className="mt-3 flex items-baseline justify-between gap-3">
				<p className="min-w-0 truncate font-display font-extrabold text-lg uppercase leading-none">
					{legend.name}
				</p>
				<span className="shrink-0 text-muted-foreground text-xs">
					{t("Legend {number}", { number: legend.numeral })}
				</span>
			</div>
			{awake ? (
				<LegendHealthBar
					className="mt-2"
					heal={heal}
					health={legend.health}
					maxHealth={legend.maxHealth}
					name={legend.name}
				/>
			) : null}
			{state === "next" ? null : (
				<LegendsRotation className="mt-2" compact legends={hunt.legends} />
			)}
			{wakes ? (
				<p className="mt-1.5 text-muted-foreground text-xs">
					Wakes{" "}
					<time dateTime={wakes.toISOString()}>{START.format(wakes)}</time>
				</p>
			) : null}
			<Link
				className="mt-3 flex h-9 w-full items-center justify-center rounded-full bg-brand font-semibold text-brand-foreground text-sm outline-none transition-colors hover:bg-brand/90 focus-visible:ring-2 focus-visible:ring-ring"
				href={`/${UPDATE_SLUG}#legends` as Route}
			>
				{awake ? t("Fight now") : t("See the hunt")}
			</Link>
		</WidgetCard>
	);
}
