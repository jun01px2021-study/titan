"use client";

import { serversOfTargets } from "@hype/contracts/staff-plugin-uploads";
import type {
	PluginServerSummary,
	ServerPlugin,
} from "@hype/contracts/staff-server-plugins";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@hype/ui/components/dialog";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import type { ReactNode } from "react";

import { StatusPill } from "@/components/admin/kit/status-pill";

import { ReloadPlugin } from "../plugin-reload/reload-plugin";
import { uploadHref, uploadsQuery } from "../plugin-uploads/upload-queries";
import { pendingNote, pluginState, pluginTitle } from "./plugin-model";
import { PluginPlace } from "./plugin-place";

function Row({ children, label }: { children: ReactNode; label: string }) {
	return (
		<div className="flex flex-col gap-0.5 sm:flex-row sm:gap-3">
			<dt className="shrink-0 text-muted-foreground sm:w-28">{label}</dt>
			<dd className="min-w-0 break-words">{children}</dd>
		</div>
	);
}

/** The upload this plugin came from on this server, with a way to it. */
function UploadRow({ file, serverId }: { file: string; serverId: string }) {
	const { data } = useQuery(uploadsQuery);
	const base = file.slice(file.lastIndexOf("/") + 1).toLowerCase();
	const upload = data?.items.find(
		({ plugins, removed, targets }) =>
			!removed &&
			plugins.some((name) => name.toLowerCase() === base) &&
			serversOfTargets(targets, data.options).includes(serverId)
	);
	return upload ? (
		<Row label="Uploaded">
			<Link
				className="underline-offset-4 hover:underline"
				href={uploadHref(upload.id)}
			>
				Versions and servers of {upload.name}
			</Link>
		</Row>
	) : null;
}

/** Why it is so, under "On" or the page that has it off. */
function placeHint(plugin: ServerPlugin): string | null {
	if (plugin.core) {
		return "Always on: other plugins, bans, sign-in or saved player data need it.";
	}
	if (plugin.offFrom === "flag") {
		return "An admin switches the feature on the Feature flags page.";
	}
	if (plugin.neededBy.length > 0) {
		return `Switched off, but it stays on while these need it: ${plugin.neededBy.join(", ")}.`;
	}
	return plugin.switchable
		? null
		: "A map config loads it from plugins/disabled/.";
}

/** Everything about one plugin; a drawer from the bottom on a phone. */
export function PluginDetails({
	canAdmin,
	onClose,
	open,
	plugin,
	server,
}: {
	canAdmin: boolean;
	onClose: () => void;
	open: boolean;
	plugin: ServerPlugin | null;
	server: PluginServerSummary;
}) {
	const state = plugin ? pluginState(plugin) : null;
	const pending = plugin ? pendingNote(plugin) : null;
	const hint = plugin ? placeHint(plugin) : null;
	return (
		<Dialog
			onOpenChange={(next) => {
				if (!next) {
					onClose();
				}
			}}
			open={open && plugin !== null}
		>
			<DialogContent className="sm:max-w-md">
				{plugin && state ? (
					<>
						<DialogHeader>
							<DialogTitle className="break-all">
								{pluginTitle(plugin)}
							</DialogTitle>
							<DialogDescription className="break-all font-mono">
								plugins/{plugin.file}
							</DialogDescription>
						</DialogHeader>
						<dl className="space-y-3 text-sm">
							<Row label="Last report">
								<StatusPill dot tone={state.tone}>
									{state.label}
								</StatusPill>
							</Row>
							<Row label="Version">
								{plugin.version || (
									<span className="text-muted-foreground">Not given</span>
								)}
							</Row>
							{plugin.error ? (
								<Row label="Load error">
									<code className="block whitespace-pre-wrap break-all rounded-md bg-tint px-2 py-1.5 font-mono text-xs">
										{plugin.error}
									</code>
								</Row>
							) : null}
							<UploadRow file={plugin.file} serverId={server.id} />
							<Row label="On or off">
								<div className="space-y-2">
									<p>
										<PluginPlace plugin={plugin} server={server} />
									</p>
									{hint ? (
										<p className="text-muted-foreground">{hint}</p>
									) : null}
									{pending ? (
										<StatusPill dot tone="wait">
											{pending}
										</StatusPill>
									) : null}
								</div>
							</Row>
							{canAdmin && plugin.status === "running" ? (
								<Row label="Reload">
									<ReloadPlugin file={plugin.file} server={server} />
								</Row>
							) : null}
						</dl>
					</>
				) : null}
			</DialogContent>
		</Dialog>
	);
}
