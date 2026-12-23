"use client";

import type {
	ServerPlugin,
	ServerPluginList,
} from "@hype/contracts/staff-server-plugins";
import { Button } from "@hype/ui/components/button";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeftIcon, PuzzleIcon, SearchXIcon } from "lucide-react";
import Link from "next/link";

import {
	FilterBar,
	FilterChips,
	SearchField,
} from "@/components/admin/kit/controls";
import { StaffTime } from "@/components/admin/kit/staff-time";
import { StatusPill } from "@/components/admin/kit/status-pill";
import { EmptyState, Panel, StaffPage } from "@/components/admin/kit/surface";
import { useUrlFilters } from "@/components/admin/kit/use-url-filters";
import { Flag } from "@/components/core/flag";
import { countLabel } from "@/lib/format";

import { placeFlag, placeLine } from "../server-place";
import {
	LoadError,
	SkeletonRows,
	useDialogTarget,
	useUrlSearch,
} from "../staff-list-parts";
import { templateHref } from "../templates/template-queries";
import { PluginDetails } from "./plugin-details";
import {
	isPluginFilter,
	LONG_LIST,
	pluginFilterOptions,
	pluginMatches,
} from "./plugin-model";
import {
	PLUGINS_HREF,
	serverPluginsQuery,
	useSwitchPlugin,
} from "./plugin-queries";
import { PluginTable } from "./plugin-table";
import { serverPluginState } from "./plugins-view";

const DEFAULTS = { q: "", show: "all" } as const satisfies Record<
	string,
	string
>;

function BackToPlugins() {
	return (
		<Button
			nativeButton={false}
			render={<Link href={PLUGINS_HREF} />}
			variant="outline"
		>
			<ArrowLeftIcon data-icon="inline-start" />
			All servers
		</Button>
	);
}

/** When the server last reported and read its switches, and when they apply. */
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
								From template {server.template.name}
							</Link>
						) : (
							"None"
						)}
					</dd>
				</div>
				<div>
					<dt className="text-muted-foreground">Last read the switches</dt>
					<dd>
						<StaffTime date={server.readAt} empty="Never" />
						{server.readAt && !readCurrent ? (
							<span className="block text-warning text-xs">
								Not the newest switch yet
							</span>
						) : null}
					</dd>
				</div>
			</dl>
			<p className="text-muted-foreground">
				A switch applies at the server&apos;s next map change: it moves the file
				to plugins/disabled/ then, and back when switched on. Core plugins
				(titan-api, titan-server) are always on. A plugin the server&apos;s
				template has off is switched in the template.
			</p>
		</Panel>
	);
}

function PluginList({
	canAdmin,
	data,
	id,
}: {
	canAdmin: boolean;
	data: ServerPluginList;
	id: string;
}) {
	const [filters, setFilters] = useUrlFilters(DEFAULTS);
	const [search, setSearch] = useUrlSearch(filters.q, (q) => setFilters({ q }));
	const details = useDialogTarget<ServerPlugin>();
	const flip = useSwitchPlugin(id);
	// The switch shows what was picked while it saves.
	const plugins = flip.isPending
		? data.plugins.map((p) =>
				p.file === flip.variables.file
					? { ...p, wantedOff: !flip.variables.on }
					: p
			)
		: data.plugins;
	const long = plugins.length >= LONG_LIST;
	const show = long && isPluginFilter(filters.show) ? filters.show : "all";
	const shown = long
		? plugins.filter((p) => pluginMatches(p, show, search))
		: plugins;
	const onSwitch = (plugin: ServerPlugin, on: boolean) =>
		flip.mutate({ file: plugin.file, on });
	const busyFile = flip.isPending ? (flip.variables?.file ?? null) : null;
	// The open details follow the newest list (after a switch).
	const open = details.target
		? (plugins.find((p) => p.file === details.target?.file) ?? details.target)
		: null;
	return (
		<>
			{long ? (
				<FilterBar>
					<SearchField
						onChange={setSearch}
						placeholder="Search by file or name"
						value={search}
					/>
					<FilterChips
						label="Show"
						onChange={(value) => setFilters({ show: value })}
						options={pluginFilterOptions(plugins)}
						value={show}
					/>
				</FilterBar>
			) : null}
			{shown.length > 0 ? (
				<Panel aria-label="Plugins" flush>
					<PluginTable
						busyFile={busyFile}
						canSwitch={canAdmin}
						onOpen={details.show}
						onSwitch={onSwitch}
						plugins={shown}
					/>
				</Panel>
			) : (
				<EmptyState
					action={
						<Button
							onClick={() => {
								setSearch("");
								setFilters({ q: "", show: "all" });
							}}
							variant="outline"
						>
							Show all
						</Button>
					}
					icon={SearchXIcon}
					title="No plugin matches"
				/>
			)}
			{canAdmin ? null : (
				<p className="text-muted-foreground text-sm">
					Switching plugins is for admins.
				</p>
			)}
			<PluginDetails
				busy={busyFile !== null}
				canSwitch={canAdmin}
				key={details.id}
				onClose={details.close}
				onSwitch={onSwitch}
				open={details.open}
				plugin={open}
			/>
		</>
	);
}

/** One game server's plugins: last report, and a switch per plugin for admins. */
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
			<StaffPage actions={<BackToPlugins />} title="Plugins">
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
			actions={<BackToPlugins />}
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
				<PluginList canAdmin={canAdmin} data={data} id={id} />
			) : (
				<EmptyState
					hint="A server sends the list of its plugins at every map start, once its titan-server plugin has this feature. Until then there is nothing here to switch."
					icon={PuzzleIcon}
					title="This server has not reported its plugins yet"
				/>
			)}
		</StaffPage>
	);
}
