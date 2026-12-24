"use client";

import {
	MAP_ADD_STEP_LABEL,
	type MapAdd,
	type MapAddServer,
	type MapAddStep,
	workshopUrl,
} from "@hype/contracts/staff-map-adds";
import type { PoolServer } from "@hype/contracts/staff-map-pools";
import {
	Collapsible,
	CollapsibleContent,
	CollapsibleTrigger,
} from "@hype/ui/components/collapsible";
import { ChevronDownIcon } from "lucide-react";

import { StatusPill } from "@/components/admin/kit/status-pill";
import { RelativeTime } from "@/components/site/relative-time";
import { countLabel, formatBytes } from "@/lib/format";

import { ServerPlaceName } from "../server-place-name";
import { MapAddActions, MissingFiles } from "./map-add-actions";
import {
	addState,
	doneCounts,
	filesMissing,
	needsLook,
	SERVER_STATE,
	STEP_STATE,
} from "./map-add-state";
import { pickedNames } from "./places";
import type { MapUpload } from "./use-map-upload";

const ROW =
	"flex flex-wrap items-start justify-between gap-x-3 gap-y-1 rounded-lg bg-tint px-3 py-2";

/** Names of what an add points at. */
export interface MapAddNames {
	pools: readonly { id: string; name: string }[];
	servers: ReadonlyMap<string, PoolServer>;
	templates: readonly { id: string; name: string }[];
}

function StepRow({ step }: { step: MapAddStep }) {
	const state = STEP_STATE[step.state];
	return (
		<li className={ROW}>
			<div className="min-w-0 flex-1 basis-48">
				<p className="font-medium text-sm">{MAP_ADD_STEP_LABEL[step.id]}</p>
				{step.message ? (
					<p className="break-words text-muted-foreground text-sm">
						{step.message}
					</p>
				) : null}
			</div>
			<div className="flex items-center gap-2">
				{step.at ? (
					<RelativeTime
						className="text-muted-foreground text-xs"
						date={step.at}
					/>
				) : null}
				<StatusPill tone={state.tone}>{state.label}</StatusPill>
			</div>
		</li>
	);
}

function ServerRow({
	place,
	server,
}: {
	place: PoolServer | undefined;
	server: MapAddServer;
}) {
	const state = SERVER_STATE[server.state];
	return (
		<li className={ROW}>
			<div className="min-w-0 flex-1 basis-48">
				{place ? (
					<ServerPlaceName className="text-sm" place={place} />
				) : (
					<p className="break-all font-medium text-sm">
						Server {server.serverId}
					</p>
				)}
				{server.message ? (
					<p className="break-words text-muted-foreground text-sm">
						{server.message}
					</p>
				) : null}
			</div>
			<StatusPill tone={state.tone}>{state.label}</StatusPill>
		</li>
	);
}

/** Where the map came from and what it was added to. */
function Facts({ add, names }: { add: MapAdd; names: MapAddNames }) {
	const pools = pickedNames(names.pools, add.poolIds, add.poolIds.length);
	const templates = pickedNames(
		names.templates,
		add.templateIds,
		add.templateIds.length
	);
	return (
		<div className="space-y-1 text-muted-foreground text-sm">
			{add.workshopId ? (
				<p>
					<a
						className="inline-flex min-h-11 items-center break-words underline underline-offset-4 hover:text-foreground md:min-h-0"
						href={workshopUrl(add.workshopId)}
						rel="noopener"
						target="_blank"
					>
						{add.title || "Workshop page"}
					</a>
				</p>
			) : null}
			{add.files.length > 0 ? (
				<p className="break-words">
					{add.files
						.map(({ name, size }) =>
							size > 0 ? `${name} (${formatBytes(size)})` : name
						)
						.join(", ")}
				</p>
			) : null}
			{pools ? <p className="break-words">Map pools: {pools}</p> : null}
			{templates ? (
				<p className="break-words">Server templates: {templates}</p>
			) : null}
		</div>
	);
}

/** One added map: its state in the header, every step and server below. */
export function MapAddCard({
	add,
	canEdit,
	names,
	upload,
}: {
	add: MapAdd;
	canEdit: boolean;
	names: MapAddNames;
	upload: MapUpload;
}) {
	const state = addState(add);
	const done = doneCounts(add);
	return (
		<li className="rounded-xl bg-card p-2">
			<Collapsible defaultOpen={add.open || needsLook(add)}>
				<CollapsibleTrigger className="group/add flex min-h-11 w-full items-center gap-3 rounded-lg px-2 py-2 text-left outline-none hover:bg-tint focus-visible:ring-2 focus-visible:ring-ring md:px-3">
					<span className="min-w-0 flex-1">
						<span className="block break-all font-semibold">{add.map}</span>
						<span className="block break-words text-muted-foreground text-sm tabular-nums">
							{add.source === "workshop" ? "From the Workshop" : "Uploaded"}
							{add.addedBy ? ` by ${add.addedBy}` : ""}
							{add.createdAt ? (
								<>
									{" "}
									<RelativeTime date={add.createdAt} />
								</>
							) : null}
							{add.servers.length > 0
								? `, on ${done.servers} of ${countLabel(add.servers.length, "server")}`
								: ""}
						</span>
					</span>
					<StatusPill tone={state.tone}>{state.label}</StatusPill>
					<ChevronDownIcon
						aria-hidden
						className="size-4 shrink-0 text-muted-foreground transition-transform group-data-panel-open/add:rotate-180"
					/>
				</CollapsibleTrigger>
				<CollapsibleContent>
					<div className="space-y-4 px-2 pt-2 pb-2 md:px-3">
						<Facts add={add} names={names} />
						{filesMissing(add) ? (
							<MissingFiles add={add} upload={upload} />
						) : (
							<ul aria-label={`Steps of ${add.map}`} className="space-y-1">
								{add.steps.map((step) => (
									<StepRow key={step.id} step={step} />
								))}
							</ul>
						)}
						{add.servers.length > 0 ? (
							<div className="space-y-2">
								<h3 className="font-semibold text-sm">Servers</h3>
								<ul aria-label={`Servers of ${add.map}`} className="space-y-1">
									{add.servers.map((server) => (
										<ServerRow
											key={server.serverId}
											place={names.servers.get(server.serverId)}
											server={server}
										/>
									))}
								</ul>
							</div>
						) : null}
					</div>
				</CollapsibleContent>
			</Collapsible>
			{canEdit ? <MapAddActions add={add} upload={upload} /> : null}
		</li>
	);
}
