"use client";

import type {
	ServerTemplateList,
	TemplateServer,
} from "@hype/contracts/staff-server-templates";
import { Button } from "@hype/ui/components/button";
import { useQuery } from "@tanstack/react-query";
import { PuzzleIcon, ServerIcon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { StatusPill } from "@/components/admin/kit/status-pill";
import {
	EmptyState,
	Panel,
	PanelTitle,
	StaffPage,
} from "@/components/admin/kit/surface";
import { RelativeTime } from "@/components/site/relative-time";

import { ConfigResultPanel } from "../configs/config-result-panel";
import { pluginsHref } from "../plugins/plugin-queries";
import { templateHref } from "../server-links";
import { placeLine } from "../server-place";
import { LoadError, SkeletonRows } from "../staff-list-parts";
import { serverPill } from "../templates/template-draft";
import { templateListQuery } from "../templates/template-queries";
import { BackToServers } from "./back-to-servers";
import { ChangeTemplateDialog } from "./change-template-dialog";
import { ServerTabs } from "./server-tabs";
import { ServerTitle } from "./server-title";

function TemplatePanel({
	canEdit,
	list,
	server,
}: {
	canEdit: boolean;
	list: ServerTemplateList;
	server: TemplateServer;
}) {
	const template = list.items.find((item) => item.id === server.templateId);
	const pill = template ? serverPill(server, template) : null;
	const [changing, setChanging] = useState(false);
	return (
		<Panel aria-label="Template" className="space-y-2">
			<PanelTitle
				actions={
					<>
						{pill ? <StatusPill {...pill}>{pill.label}</StatusPill> : null}
						{canEdit && (template || list.items.length > 0) ? (
							<Button
								onClick={() => setChanging(true)}
								size="sm"
								variant="outline"
							>
								{template ? "Change template" : "Pick a template"}
							</Button>
						) : null}
					</>
				}
				hint={
					template
						? "What this server runs. A change arrives at its next map change."
						: "No template: it has All servers and its own exceptions, and keeps its own map rotation."
				}
				title="Template"
			/>
			{template ? (
				<p className="text-sm">
					<Link
						className="font-medium underline-offset-4 hover:underline focus-visible:underline"
						href={templateHref(template.id)}
					>
						{template.name}
					</Link>
					{server.reportedAt ? (
						<span className="text-muted-foreground">
							, reported <RelativeTime date={server.reportedAt} />
						</span>
					) : null}
				</p>
			) : null}
			{canEdit ? (
				<ChangeTemplateDialog
					list={list}
					onOpenChange={setChanging}
					open={changing}
					server={server}
				/>
			) : null}
		</Panel>
	);
}

/** One game server: its template, and what it runs on a map. */
export function ServerPage({ canEdit, id }: { canEdit: boolean; id: string }) {
	const list = useQuery(templateListQuery);
	const server = list.data?.servers.find((s) => s.id === id);
	if (list.data && server) {
		return (
			<StaffPage
				actions={
					<>
						<BackToServers />
						<Button
							nativeButton={false}
							render={<Link href={pluginsHref(id)} />}
							variant="outline"
						>
							<PuzzleIcon data-icon="inline-start" />
							Plugin report
						</Button>
					</>
				}
				description={placeLine(server, server.enabled ? null : "switched off")}
				title={<ServerTitle place={server} />}
			>
				<ServerTabs id={id} />
				<TemplatePanel canEdit={canEdit} list={list.data} server={server} />
				<ConfigResultPanel server={id} />
			</StaffPage>
		);
	}
	let body = <SkeletonRows className="h-24 rounded-xl" count={3} />;
	if (list.data) {
		body = (
			<EmptyState
				hint="It may have been deleted."
				icon={ServerIcon}
				title="This server is not on the list"
			/>
		);
	} else if (list.error) {
		body = (
			<LoadError
				error={list.error}
				onRetry={() => list.refetch()}
				title="Could not load this server"
			/>
		);
	}
	return (
		<StaffPage actions={<BackToServers />} title="Game server">
			{body}
		</StaffPage>
	);
}
