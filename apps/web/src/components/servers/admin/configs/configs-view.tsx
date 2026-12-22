"use client";

import { byText } from "@hype/contracts/list-options";
import type {
	ConfigServer,
	ServerConfigSummary,
} from "@hype/contracts/staff-server-configs";
import { Button } from "@hype/ui/components/button";
import { useQuery } from "@tanstack/react-query";
import { ChevronRightIcon, PackageIcon, PlusIcon } from "lucide-react";
import Link from "next/link";
import { type ReactNode, useState } from "react";

import {
	ListTools,
	NoListMatch,
	useListTools,
} from "@/components/admin/kit/list-tools";
import {
	byNewest,
	type ListFilter,
	type ListSort,
} from "@/components/admin/kit/list-tools-rows";
import { StatusPill } from "@/components/admin/kit/status-pill";
import { EmptyState, Panel, PanelTitle } from "@/components/admin/kit/surface";
import { RelativeTime } from "@/components/site/relative-time";
import { countLabel } from "@/lib/format";

import { placeLine } from "../server-place";
import { LoadError, SkeletonRows } from "../staff-list-parts";
import { configHref, configListQuery } from "./config-queries";
import { ConfigResultPanel } from "./config-result-panel";
import { CreatePackDialog } from "./create-pack-dialog";

const PACK_FILTERS: readonly ListFilter<ServerConfigSummary>[] = [
	{ label: "In use", match: (c) => c.serverIds.length > 0, value: "used" },
	{
		label: "Not in use",
		match: (c) => c.serverIds.length === 0,
		value: "unused",
	},
];

const OWN_FILTERS: readonly ListFilter<ServerConfigSummary>[] = [
	{ label: "Saved", match: (c) => c.revision > 0, value: "saved" },
	{ label: "Not saved yet", match: (c) => c.revision === 0, value: "empty" },
];

const SORTS: readonly ListSort<ServerConfigSummary>[] = [
	{ compare: byText((row) => row.name), label: "Name", value: "name" },
	{
		compare: (a, b) => byNewest(a.updatedAt, b.updatedAt),
		label: "Saved last",
		value: "saved",
	},
];

const packText = (pack: ServerConfigSummary) =>
	[pack.name, ...pack.matches].join(" ");

const serverIdOf = (config: ServerConfigSummary) =>
	config.key.slice("server-".length);

function contentText(config: ServerConfigSummary): string {
	const parts = [
		countLabel(config.pluginCount, "plugin"),
		countLabel(config.settingCount, "setting"),
	];
	if (config.kind === "pack") {
		parts.push(countLabel(config.mapCount, "single map"));
	}
	return parts.join(", ");
}

function Saved({ config }: { config: ServerConfigSummary }) {
	if (config.revision === 0) {
		return <>Not saved yet</>;
	}
	return (
		<>
			Version {config.revision}
			{config.updatedAt ? (
				<>
					, saved <RelativeTime date={config.updatedAt} />
				</>
			) : null}
		</>
	);
}

function ConfigCard({
	config,
	pill,
	sub,
}: {
	config: ServerConfigSummary;
	pill: ReactNode;
	sub?: string;
}) {
	return (
		<li>
			<Link
				className="flex items-center gap-3 rounded-xl bg-card p-4 outline-none transition-colors hover:bg-tint-strong focus-visible:ring-2 focus-visible:ring-ring"
				href={configHref(config.key)}
			>
				<div className="min-w-0 flex-1 space-y-1">
					<p className="break-all font-semibold">
						{config.name}
						{sub ? (
							<span className="font-normal text-muted-foreground"> {sub}</span>
						) : null}
					</p>
					{config.kind === "pack" && config.matches.length > 0 ? (
						<p className="break-all font-mono text-muted-foreground text-xs">
							{config.matches.join(", ")}
						</p>
					) : null}
					<p className="text-muted-foreground text-sm tabular-nums">
						{contentText(config)}. <Saved config={config} />
					</p>
				</div>
				{pill}
				<ChevronRightIcon
					aria-hidden
					className="size-4 shrink-0 text-muted-foreground"
				/>
			</Link>
		</li>
	);
}

function packPill(pack: ServerConfigSummary) {
	const servers = pack.serverIds.length;
	return (
		<StatusPill tone={servers > 0 ? "good" : "neutral"}>
			{servers > 0 ? `On ${countLabel(servers, "server")}` : "Not in use"}
		</StatusPill>
	);
}

function ServersPanel({
	configs,
	servers,
}: {
	configs: ServerConfigSummary[];
	servers: ConfigServer[];
}) {
	const byId = new Map(servers.map((s) => [s.id, s]));
	const { shown, tools } = useListTools({
		filters: OWN_FILTERS,
		prefix: "server-",
		rows: configs,
		sorts: SORTS,
		textOf: (config) => {
			const server = byId.get(serverIdOf(config));
			return server ? `${config.name} ${placeLine(server)}` : config.name;
		},
	});
	return (
		<Panel aria-label="Each server">
			<PanelTitle
				hint="Only what one server does differently. It goes on top of all servers and its packs."
				title="Each server"
			/>
			{configs.length > 0 ? (
				<>
					<div className="mt-3">
						<ListTools
							label="Search servers"
							placeholder="Name, address or country"
							tools={tools}
						/>
					</div>
					{shown.length === 0 ? (
						<NoListMatch noun="servers" tools={tools} />
					) : null}
					<ul className="mt-3 space-y-2">
						{shown.map((config) => {
							const server = byId.get(serverIdOf(config));
							return (
								<ConfigCard
									config={config}
									key={config.key}
									pill={
										server?.enabled === false ? (
											<StatusPill tone="wait">Switched off</StatusPill>
										) : null
									}
									sub={server ? placeLine(server) : undefined}
								/>
							);
						})}
					</ul>
				</>
			) : (
				<p className="mt-3 text-muted-foreground text-sm">
					No game servers are registered.
				</p>
			)}
		</Panel>
	);
}

/** The config of all servers, the mode packs and each server's own part. */
export function ConfigsView({ canEdit }: { canEdit: boolean }) {
	const list = useQuery(configListQuery);
	const [creating, setCreating] = useState(false);
	const create = canEdit ? (
		<Button onClick={() => setCreating(true)}>
			<PlusIcon data-icon="inline-start" />
			New pack
		</Button>
	) : null;
	const { data } = list;
	const packs = data?.items.filter((c) => c.kind === "pack") ?? [];
	const { shown, tools } = useListTools({
		filters: PACK_FILTERS,
		rows: packs,
		sorts: SORTS,
		textOf: packText,
	});
	if (!data) {
		return list.error ? (
			<LoadError
				error={list.error}
				onRetry={() => list.refetch()}
				title="Could not load the configs"
			/>
		) : (
			<SkeletonRows className="h-24 rounded-xl" count={4} />
		);
	}
	const all = data.items.filter((c) => c.kind === "all");
	const own = data.items.filter((c) => c.kind === "server");
	return (
		<div className="space-y-5">
			<p className="text-muted-foreground text-sm">
				A server runs all servers first, then the pack for its map, then its own
				part, then that map's own lines. A later level wins.
			</p>
			<ul aria-label="All servers" className="space-y-2">
				{all.map((config) => (
					<ConfigCard config={config} key={config.key} pill={null} />
				))}
			</ul>
			{packs.length > 0 ? (
				<section aria-label="Mode packs" className="space-y-2">
					<PanelTitle
						actions={create}
						title={countLabel(packs.length, "mode pack")}
					/>
					<ListTools
						label="Search mode packs"
						placeholder="Name or map prefix"
						tools={tools}
					/>
					{shown.length === 0 ? (
						<NoListMatch noun="mode packs" tools={tools} />
					) : null}
					<ul className="space-y-2">
						{shown.map((pack) => (
							<ConfigCard config={pack} key={pack.key} pill={packPill(pack)} />
						))}
					</ul>
				</section>
			) : (
				<EmptyState
					action={create}
					hint={
						canEdit
							? "A pack holds the plugins and settings of one game mode, for the maps it names."
							: "An admin makes the packs."
					}
					icon={PackageIcon}
					title="No mode packs yet"
				/>
			)}
			<ServersPanel configs={own} servers={data.servers} />
			<ConfigResultPanel servers={data.servers} />
			{canEdit ? (
				<CreatePackDialog onOpenChange={setCreating} open={creating} />
			) : null}
		</div>
	);
}
