"use client";

import type { ServerHost } from "@hype/contracts/staff-server-hosts";
import { Button } from "@hype/ui/components/button";
import { Tabs, TabsList, TabsTrigger } from "@hype/ui/components/tabs";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeftIcon, PlugZapIcon, ServerOffIcon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { StatusPill } from "@/components/admin/kit/status-pill";
import { EmptyState, StaffPage } from "@/components/admin/kit/surface";
import { Flag } from "@/components/core/flag";

import { ConsoleLink } from "../console/console-link";
import { placeFlag, placeLine } from "../server-place";
import { LoadError, SkeletonRows } from "../staff-list-parts";
import { HostBackups } from "./host-backups";
import { HostConsole } from "./host-console";
import { HostFiles } from "./host-files";
import { HOSTS_HREF, hostListQuery, hostStatusQuery } from "./host-queries";
import { HostStatusPanel } from "./host-status";
import { hostState } from "./hosts-view";

type Part = "backups" | "console" | "files";

function BackToHosts() {
	return (
		<Button
			nativeButton={false}
			render={<Link href={HOSTS_HREF} />}
			variant="outline"
		>
			<ArrowLeftIcon data-icon="inline-start" />
			All servers
		</Button>
	);
}

function StatusArea({ canAdmin, id }: { canAdmin: boolean; id: string }) {
	const status = useQuery(hostStatusQuery(id));
	if (status.data) {
		return <HostStatusPanel canPower={canAdmin} status={status.data} />;
	}
	return status.error ? (
		<LoadError
			error={status.error}
			onRetry={() => status.refetch()}
			title="Could not reach this server's machine"
		/>
	) : (
		<SkeletonRows className="h-32 rounded-xl" count={1} />
	);
}

function Connected({
	canAdmin,
	canRoot,
	host,
}: {
	canAdmin: boolean;
	canRoot: boolean;
	host: ServerHost;
}) {
	const [part, setPart] = useState<Part>("console");
	const canWrite = canAdmin && host.writes;
	return (
		<>
			<StatusArea canAdmin={canAdmin} id={host.id} />
			{canAdmin ? (
				<>
					<Tabs onValueChange={(v) => setPart(v as Part)} value={part}>
						<TabsList>
							<TabsTrigger value="console">Console</TabsTrigger>
							<TabsTrigger value="files">Files</TabsTrigger>
							<TabsTrigger value="backups">Backups</TabsTrigger>
						</TabsList>
					</Tabs>
					{part === "console" ? (
						<HostConsole canSend={canWrite} id={host.id} />
					) : null}
					{part === "files" ? (
						<HostFiles canWrite={canWrite} id={host.id} />
					) : null}
					{part === "backups" ? (
						<HostBackups canRoot={canRoot} canWrite={canWrite} id={host.id} />
					) : null}
				</>
			) : (
				<p className="text-muted-foreground text-sm">
					The console, files and backups are for admins.
				</p>
			)}
		</>
	);
}

/** One game server's machine: status for mods; console, files and backups for admins. */
export function HostPage({
	canAdmin,
	canRoot,
	id,
}: {
	canAdmin: boolean;
	canRoot: boolean;
	id: string;
}) {
	const list = useQuery(hostListQuery);
	const host = list.data?.items.find((item) => item.id === id);
	if (!host) {
		let body = <SkeletonRows className="h-24 rounded-xl" count={3} />;
		if (list.error) {
			body = (
				<LoadError
					error={list.error}
					onRetry={() => list.refetch()}
					title="Could not load the servers"
				/>
			);
		} else if (list.data) {
			body = (
				<EmptyState icon={ServerOffIcon} title="No game server has this id" />
			);
		}
		return (
			<StaffPage actions={<BackToHosts />} title="Server machine">
				{body}
			</StaffPage>
		);
	}
	const state = hostState(host);
	return (
		<StaffPage
			actions={
				<>
					<ConsoleLink id={id} />
					<BackToHosts />
				</>
			}
			badge={
				<StatusPill dot tone={state.tone}>
					{state.label}
				</StatusPill>
			}
			description={placeLine(host)}
			title={
				<span className="inline-flex items-center gap-2 break-all">
					<Flag className="h-4 w-6" code={placeFlag(host)} />
					{host.name}
				</span>
			}
		>
			{host.problem ? (
				<EmptyState
					hint={host.problem}
					icon={PlugZapIcon}
					title="Not connected"
				/>
			) : (
				<Connected canAdmin={canAdmin} canRoot={canRoot} host={host} />
			)}
		</StaffPage>
	);
}
