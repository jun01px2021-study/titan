"use client";

import type { MapAddPlaces } from "@hype/contracts/staff-map-adds";
import type { MapPoolList } from "@hype/contracts/staff-map-pools";
import type { ServerTemplateSummary } from "@hype/contracts/staff-server-templates";
import { Button } from "@hype/ui/components/button";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

import { countLabel } from "@/lib/format";

import { poolListQuery } from "../map-pools/pool-queries";
import { placeLine } from "../server-place";
import { LoadError, SkeletonRows } from "../staff-list-parts";
import { templateListQuery } from "../templates/template-queries";
import { PickPlacesDialog, type PlaceKind } from "./pick-places-dialog";
import { pickedNames, reachedServers } from "./places";

type PlaceKey = keyof MapAddPlaces;

const kindsOf = (
	{ items, servers }: MapPoolList,
	templates: readonly ServerTemplateSummary[]
): Record<PlaceKey, PlaceKind> => ({
	poolIds: {
		hint: "The map is added to every pool you tick.",
		noun: "map pool",
		rows: items.map((pool) => ({
			detail: `${countLabel(pool.mapCount, "map")}, on ${countLabel(pool.serverIds.length, "server")}`,
			id: pool.id,
			name: pool.name,
		})),
		title: "Map pools",
	},
	serverIds: {
		hint: "These servers get the file, and staff can change to the map there. It joins their rotation only through a map pool.",
		noun: "server",
		rows: servers.map((server) => ({
			detail: placeLine(server, server.enabled ? null : "switched off"),
			id: server.id,
			name: server.name,
		})),
		title: "Servers",
	},
	templateIds: {
		hint: "Every server of these templates gets the file.",
		noun: "server template",
		rows: templates.map((template) => ({
			detail: `On ${countLabel(template.serverIds.length, "server")}`,
			id: template.id,
			name: template.name,
		})),
		title: "Server templates",
	},
});

const ORDER: readonly PlaceKey[] = ["poolIds", "templateIds", "serverIds"];

function KindRow({
	kind,
	onPick,
	picked,
}: {
	kind: PlaceKind;
	onPick: (ids: string[]) => void;
	picked: readonly string[];
}) {
	const [open, setOpen] = useState(false);
	return (
		<li className="flex min-h-14 items-center gap-3 rounded-lg bg-tint px-3 py-1.5">
			<div className="min-w-0 flex-1">
				<p className="font-medium text-sm">{kind.title}</p>
				<p className="break-words text-muted-foreground text-sm">
					{kind.rows.length > 0
						? pickedNames(kind.rows, picked) || "None"
						: "There are none yet"}
				</p>
			</div>
			{kind.rows.length > 0 ? (
				<>
					<Button
						aria-label={`Choose ${kind.title.toLowerCase()}`}
						className="h-11 px-4 md:h-9"
						onClick={() => setOpen(true)}
						type="button"
						variant="outline"
					>
						Choose
					</Button>
					<PickPlacesDialog
						kind={kind}
						onOpenChange={setOpen}
						onPick={onPick}
						open={open}
						picked={picked}
					/>
				</>
			) : null}
		</li>
	);
}

function reachText(count: number): string {
	return count > 0
		? `${countLabel(count, "server")} will get the map right away.`
		: "No server gets it right away. Any server fetches it by itself the first time it plays it.";
}

/** The pools, server templates and servers that get the new map. */
export function PlacesField({
	onChange,
	places,
}: {
	onChange: (places: MapAddPlaces) => void;
	places: MapAddPlaces;
}) {
	const pools = useQuery(poolListQuery);
	const templates = useQuery(templateListQuery);
	if (!(pools.data && templates.data)) {
		const error = pools.error ?? templates.error;
		return error ? (
			<LoadError
				error={error}
				onRetry={() => {
					pools.refetch();
					templates.refetch();
				}}
				title="Could not load the pools and servers"
			/>
		) : (
			<SkeletonRows className="h-14 rounded-lg" count={3} />
		);
	}
	const kinds = kindsOf(pools.data, templates.data.items);
	return (
		<div className="space-y-2">
			<ul className="space-y-1">
				{ORDER.map((key) => (
					<KindRow
						key={key}
						kind={kinds[key]}
						onPick={(ids) => onChange({ ...places, [key]: ids })}
						picked={places[key]}
					/>
				))}
			</ul>
			<p className="text-muted-foreground text-sm" role="status">
				{reachText(reachedServers(places, pools.data.servers).length)}
			</p>
		</div>
	);
}
