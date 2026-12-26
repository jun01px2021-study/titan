import { Badge } from "@hype/ui/components/badge";
import {
	TableBody,
	TableHead,
	TableHeader,
	TableRow,
} from "@hype/ui/components/table";

import { StackCell, StackTable } from "@/components/admin/kit/stack-table";
import { RelativeTime } from "@/components/site/relative-time";

import type { SyncInstall } from "./types";

/** Plugin installs of the server: version, sequence, lag and outbox health. */
export function InstallsTable({ installs }: { installs: SyncInstall[] }) {
	if (installs.length === 0) {
		return <p className="text-muted-foreground text-sm">No installs yet.</p>;
	}
	return (
		<StackTable stack="3xl">
			<TableHeader>
				<TableRow>
					<TableHead>Install</TableHead>
					<TableHead>Plugin</TableHead>
					<TableHead>Last seq</TableHead>
					<TableHead>Lag</TableHead>
					<TableHead>Outbox</TableHead>
					<TableHead>Last batch</TableHead>
				</TableRow>
			</TableHeader>
			<TableBody>
				{installs.map((i) => (
					<TableRow key={i.installId}>
						<StackCell
							className="wrap-anywhere whitespace-normal font-mono text-xs"
							lead
						>
							{i.installId}
							{i.supersededAt ? (
								<Badge className="ml-2" variant="outline">
									superseded
								</Badge>
							) : null}
						</StackCell>
						<StackCell className="text-xs" label="Plugin">
							{i.pluginVersion}
						</StackCell>
						<StackCell className="font-mono text-xs" label="Last seq">
							{i.lastSeq ?? "-"}
						</StackCell>
						<StackCell className="text-xs" label="Lag">
							{i.lagSeconds === null ? "-" : `${i.lagSeconds}s`}
						</StackCell>
						<StackCell className="text-xs" label="Outbox">
							<OutboxCell outbox={i.outbox ?? null} />
						</StackCell>
						<StackCell
							className="text-muted-foreground text-xs"
							label="Last batch"
						>
							{i.lastBatchAt ? <RelativeTime date={i.lastBatchAt} /> : "-"}
						</StackCell>
					</TableRow>
				))}
			</TableBody>
		</StackTable>
	);
}

function OutboxCell({ outbox }: { outbox: SyncInstall["outbox"] }) {
	if (!outbox) {
		return <span className="text-muted-foreground">-</span>;
	}
	return (
		<span className="flex flex-wrap items-center gap-1">
			<span className="font-mono">
				{outbox.depth} rows
				{outbox.depth > 0 ? ` · ${outbox.oldestAgeS}s old` : ""}
			</span>
			{outbox.breaker === "online" ? null : (
				<Badge variant="outline">{outbox.breaker}</Badge>
			)}
			{outbox.deadLetter24h > 0 ? (
				<Badge variant="destructive">
					{outbox.deadLetter24h} dropped (24 h)
				</Badge>
			) : null}
		</span>
	);
}
