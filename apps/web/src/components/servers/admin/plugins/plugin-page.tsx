"use client";

import type {
	ServerPlugin,
	ServerPluginList,
} from "@hype/contracts/staff-server-plugins";
import { useQuery } from "@tanstack/react-query";
import { PuzzleIcon } from "lucide-react";
import Link from "next/link";

import {
	ListTools,
	NoListMatch,
	useListTools,
} from "@/components/admin/kit/list-tools";
import { StaffTime } from "@/components/admin/kit/staff-time";
import { StatusPill } from "@/components/admin/kit/status-pill";
import { EmptyState, Panel, StaffPage } from "@/components/admin/kit/surface";
import { Flag } from "@/components/core/flag";
import { countLabel } from "@/lib/format";

import { exceptionsHref, templateHref } from "../server-links";
import { placeFlag, placeLine } from "../server-place";
import { LoadError, SkeletonRows, useDialogTarget } from "../staff-list-parts";
import { PluginDetails } from "./plugin-details";
import { PLUGIN_FILTERS, PLUGIN_SORTS, pluginText } from "./plugin-model";
import { serverPluginsQuery } from "./plugin-queries";
import { PluginTable } from "./plugin-table";
import { AllServersButton } from "./plugins-buttons";
import { serverPluginState } from "./plugins-view";

/** When the server last reported and read its lists, and when a change applies. */
function Summary({ data }: { data: ServerPluginList }) {
	const { server } = data;
	const readCurrent =
		server.readRevision !== null && server.readRevision >= server.revision;
	const reported = data.plugins.filter((p) => p.status).length;
	return (
		<Panel aria-label="Reports" className="space-y-4 text-sm">
			<dl className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-3">
				<div>
					<dt className="text-muted-foreground">Last report</dt>
					<dd>
						<StaffTime date={server.reportedAt} empty="Never" />
					</dd>
				</div>
				<div>
					<dt className="text-muted-foreground">Plugins in it</dt>
					<dd>{server.reportedAt ? countLabel(reported, "plugin") : "None"}</dd>
				</div>
				<div>
					<dt className="text-muted-foreground">Server template</dt>
					<dd>
						{server.template ? (
							<Link
								className="underline-offset-4 hover:underline"
								href={templateHref(server.template.id)}
							>
								{server.template.name}
							</Link>
						) : (
							"None"
						)}
					</dd>
				</div>
				<div>
					<dt className="text-muted-foreground">Last read its lists</dt>
					<dd>
						<StaffTime date={server.readAt} empty="Never" />
						{server.readAt && !readCurrent ? (
							<span className="block text-warning text-xs">
								Not the newest change yet
							</span>
						) : null}
					</dd>
				</div>
			</dl>
			<p className="text-muted-foreground">
				A plugin goes on or off in one place: for all servers, in the
				server&apos;s template, or in its{" "}
				<Link
					className="text-foreground underline-offset-4 hover:underline"
					href={exceptionsHref(server.id)}
				>
					exceptions
				</Link>
				. A change applies at the server&apos;s next map change.
			</p>
		</Panel>
	);
}

function PluginList({
	canAdmin,
	data,
}: {
	canAdmin: boolean;
	data: ServerPluginList;
}) {
	const details = useDialogTarget<ServerPlugin>();
	const { shown, tools } = useListTools({
		filters: PLUGIN_FILTERS,
		rows: data.plugins,
		sorts: PLUGIN_SORTS,
		textOf: pluginText,
	});
	return (
		<>
			<ListTools
				label="Search plugins"
				placeholder="Name or file"
				tools={tools}
			/>
			{shown.length > 0 ? (
				<Panel aria-label="Plugins" flush>
					<PluginTable
						onOpen={details.show}
						plugins={shown}
						server={data.server}
					/>
				</Panel>
			) : (
				<NoListMatch noun="plugins" tools={tools} />
			)}
			<PluginDetails
				canAdmin={canAdmin}
				key={details.id}
				onClose={details.close}
				open={details.open}
				plugin={details.target}
				server={data.server}
			/>
		</>
	);
}

/** One game server's plugins: its last report, and what has a plugin off. */
export function PluginPage({
	canAdmin,
	id,
}: {
	canAdmin: boolean;
	id: string;
}) {
	const query = useQuery(serverPluginsQuery(id));
	const { data } = query;
	if (!data) {
		return (
			<StaffPage actions={<AllServersButton />} title="Plugins">
				{query.error ? (
					<LoadError
						error={query.error}
						onRetry={() => query.refetch()}
						title="Could not load this server's plugins"
					/>
				) : (
					<SkeletonRows className="h-24 rounded-xl" count={3} />
				)}
			</StaffPage>
		);
	}
	const state = serverPluginState(data.server);
	return (
		<StaffPage
			actions={<AllServersButton />}
			badge={
				<StatusPill dot tone={state.tone}>
					{state.label}
				</StatusPill>
			}
			description={`Plugins · ${placeLine(data.server)}`}
			title={
				<span className="inline-flex items-center gap-2 break-all">
					<Flag className="h-4 w-6" code={placeFlag(data.server)} />
					{data.server.name}
				</span>
			}
		>
			<Summary data={data} />
			{data.plugins.length > 0 ? (
				<PluginList canAdmin={canAdmin} data={data} />
			) : (
				<EmptyState
					hint="A server sends the list of its plugins at every map start. Change its map, or check that it is running, then look again."
					icon={PuzzleIcon}
					title="This server has not reported its plugins yet"
				/>
			)}
		</StaffPage>
	);
}
