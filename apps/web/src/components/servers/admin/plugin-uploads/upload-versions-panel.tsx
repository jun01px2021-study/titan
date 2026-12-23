"use client";

import {
	PLUGIN_UPLOAD_VERSIONS_KEPT,
	type PluginUploadDetail,
	type PluginUploadVersion,
} from "@hype/contracts/staff-plugin-uploads";
import { formatBytes } from "@hype/contracts/staff-server-hosts";
import { Button } from "@hype/ui/components/button";
import { Undo2Icon } from "lucide-react";
import { useState } from "react";

import { StaffTime } from "@/components/admin/kit/staff-time";
import { StatusPill } from "@/components/admin/kit/status-pill";
import { Panel, PanelTitle } from "@/components/admin/kit/surface";
import { ConfirmButton } from "@/components/core/confirm-button";
import { countLabel } from "@/lib/format";

import { versionText } from "./upload-model";
import { PluginFacts } from "./upload-preview";

/** More versions than this start folded. */
const SHOWN = 5;

function VersionRow({
	busy,
	canReturn,
	current,
	onReturn,
	upload,
	version,
}: {
	busy: boolean;
	canReturn: boolean;
	current: boolean;
	onReturn: () => void;
	upload: PluginUploadDetail;
	version: PluginUploadVersion;
}) {
	const [open, setOpen] = useState(false);
	const name = versionText(version);
	return (
		<li className="space-y-2 py-3">
			<div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
				<div className="min-w-0 text-sm">
					<p className="font-medium">
						{version.version
							? `Version ${version.version}`
							: `Upload ${version.number}`}
					</p>
					<div className="text-muted-foreground">
						{version.version ? `Upload ${version.number}` : null}
						<StaffTime date={version.at} />
					</div>
				</div>
				{current ? <StatusPill tone="accent">Picked</StatusPill> : null}
				{canReturn && !current ? (
					<ConfirmButton
						busy={busy}
						confirmLabel="Go back"
						description={`Every server of ${upload.name} goes from ${versionText(upload)} to ${name} at its next map change. The newer version stays kept.`}
						onConfirm={onReturn}
						title={`Go to ${name}?`}
					>
						<Undo2Icon data-icon="inline-start" />
						Use this version
					</ConfirmButton>
				) : null}
			</div>
			<Button
				aria-expanded={open}
				onClick={() => setOpen(!open)}
				size="xs"
				variant="ghost"
			>
				{open ? "Hide files" : countLabel(version.files.length, "file")}
			</Button>
			{open ? (
				<div className="space-y-3 rounded-lg bg-tint px-3 py-2.5">
					{version.plugins.map((plugin) => (
						<PluginFacts key={plugin.file} plugin={plugin} />
					))}
					<ul className="space-y-1 text-xs">
						{version.files.map(({ path, size }) => (
							<li className="flex justify-between gap-3" key={path}>
								<span className="min-w-0 break-all font-mono">{path}</span>
								<span className="shrink-0 text-muted-foreground">
									{formatBytes(size)}
								</span>
							</li>
						))}
					</ul>
				</div>
			) : null}
		</li>
	);
}

/** Every kept version; going back to one takes a click and a confirm. */
export function UploadVersionsPanel({
	busy,
	canAdmin,
	onReturn,
	upload,
}: {
	busy: boolean;
	canAdmin: boolean;
	onReturn: (version: number) => void;
	upload: PluginUploadDetail;
}) {
	const [all, setAll] = useState(false);
	const { versions } = upload;
	const shown = all ? versions : versions.slice(0, SHOWN);
	return (
		<Panel aria-label="Versions">
			<PanelTitle
				hint={`The newest ${PLUGIN_UPLOAD_VERSIONS_KEPT} are kept. A version that fails to load on a server goes back there on its own.`}
				title="Versions"
			/>
			<ul className="mt-2">
				{shown.map((version) => (
					<VersionRow
						busy={busy}
						canReturn={canAdmin && !upload.removed}
						current={version.number === upload.number}
						key={version.number}
						onReturn={() => onReturn(version.number)}
						upload={upload}
						version={version}
					/>
				))}
			</ul>
			{versions.length > shown.length ? (
				<Button onClick={() => setAll(true)} size="sm" variant="outline">
					Show all {versions.length} versions
				</Button>
			) : null}
		</Panel>
	);
}
