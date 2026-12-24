"use client";

import {
	MAP_WEEK_CHECK_MINUTES,
	type MapWeekPool,
	type MapWeekPoolState,
	type StaffMapWeek,
} from "@hype/contracts/staff-map-week";
import { Switch } from "@hype/ui/components/switch";
import { ServerIcon } from "lucide-react";
import Link from "next/link";
import { useId } from "react";

import { StatusPill, type Tone } from "@/components/admin/kit/status-pill";
import { Panel, PanelTitle } from "@/components/admin/kit/surface";

import { poolHref } from "../map-pools/pool-queries";
import { useMapWeekChange } from "./map-week-queries";

const STATE: Record<MapWeekPoolState, { label: string; tone: Tone }> = {
	added: { label: "Has it", tone: "good" },
	had: { label: "Had it already", tone: "neutral" },
	removed: { label: "Taken out", tone: "neutral" },
	skipped: { label: "Left out", tone: "wait" },
};

function PoolRow({ pool }: { pool: MapWeekPool }) {
	const { label, tone } = STATE[pool.state];
	return (
		<li className="flex flex-wrap items-start gap-x-3 gap-y-2 rounded-lg bg-tint px-3 py-2.5">
			<div className="min-w-0 flex-1 basis-48">
				<p className="break-words font-semibold">
					<Link className="hover:underline" href={poolHref(pool.poolId)}>
						{pool.name}
					</Link>
				</p>
				<p className="break-words text-muted-foreground text-sm">
					{pool.map}: {pool.message}
				</p>
			</div>
			<StatusPill tone={tone}>{label}</StatusPill>
		</li>
	);
}

/** The switch for the map pools, and what happened in each one. */
export function WeekPoolsPanel({
	canEdit,
	data,
}: {
	canEdit: boolean;
	data: StaffMapWeek;
}) {
	const id = useId();
	const change = useMapWeekChange();
	const { live, pools } = data;
	const pending = change.isPending ? change.variables.body : null;
	return (
		<Panel aria-label="Map pools" className="space-y-4">
			<PanelTitle
				actions={
					<Switch
						aria-labelledby={id}
						checked={pending && "live" in pending ? pending.live : live}
						disabled={!canEdit || change.isPending}
						onCheckedChange={(on) =>
							change.mutate({
								body: { live: on },
								done: on
									? "Map pools get the map of the week"
									: "The map of the week comes out of the pools",
								path: "live",
							})
						}
					/>
				}
				hint="Each pool with maps of the same game mode gets the map for the week, when all its servers have the file. It never changes the running map. After the week it comes out again, unless the pool had it already."
				icon={ServerIcon}
				title={<span id={id}>Put it in the map pools</span>}
			/>
			{pools.length > 0 ? (
				<ul className="space-y-2">
					{pools.map((pool) => (
						<PoolRow key={`${pool.poolId}-${pool.map}`} pool={pool} />
					))}
				</ul>
			) : (
				<p className="text-muted-foreground text-sm">
					{live
						? `No pool was looked at yet. That happens every ${MAP_WEEK_CHECK_MINUTES} minutes.`
						: "This is off, so the map only shows on the site. Switch it on and the pools follow within minutes."}
				</p>
			)}
		</Panel>
	);
}
