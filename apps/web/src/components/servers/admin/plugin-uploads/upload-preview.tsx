"use client";

import type {
	PluginUploadCheck,
	PluginUploadPlugin,
} from "@hype/contracts/staff-plugin-uploads";
import { Checkbox } from "@hype/ui/components/checkbox";
import {
	CircleAlertIcon,
	type LucideIcon,
	TriangleAlertIcon,
} from "lucide-react";
import { useId } from "react";

import { StatusPill, type Tone } from "@/components/admin/kit/status-pill";
import { Panel, PanelTitle } from "@/components/admin/kit/surface";
import { countLabel } from "@/lib/format";

import { versionText } from "./upload-model";

/** Name, version, author and what it says it does, from the .smx itself. */
export function PluginFacts({ plugin }: { plugin: PluginUploadPlugin }) {
	return (
		<div className="min-w-0 text-sm">
			<p className="font-medium">
				{plugin.name || plugin.file}
				{plugin.version ? (
					<span className="text-muted-foreground"> {plugin.version}</span>
				) : null}
			</p>
			<p className="text-muted-foreground">
				{plugin.author ? `By ${plugin.author}` : "No author given"} ·{" "}
				<span className="break-all font-mono text-xs">{plugin.file}</span>
			</p>
			{plugin.description ? (
				<p className="mt-0.5 break-words">{plugin.description}</p>
			) : null}
		</div>
	);
}

function Notes({
	icon: Icon,
	items,
	title,
	tone,
}: {
	icon: LucideIcon;
	items: readonly string[];
	title: string;
	tone: "bad" | "wait";
}) {
	if (items.length === 0) {
		return null;
	}
	return (
		<div
			className={
				tone === "bad"
					? "rounded-lg bg-destructive/12 px-3 py-2.5 text-sm"
					: "rounded-lg bg-warning/15 px-3 py-2.5 text-sm"
			}
			role={tone === "bad" ? "alert" : "status"}
		>
			<p className="flex items-center gap-2 font-medium">
				<Icon aria-hidden className="size-4 shrink-0" />
				{title}
			</p>
			<ul className="mt-1 list-disc space-y-1 pl-6">
				{items.map((item) => (
					<li className="break-words" key={item}>
						{item}
					</li>
				))}
			</ul>
		</div>
	);
}

/** The current version's files that are not in this upload: keep or drop them. */
function KeepFiles({
	disabled,
	keep,
	kept,
	onKeep,
}: {
	disabled: boolean;
	keep: boolean;
	kept: PluginUploadCheck["kept"];
	onKeep: (keep: boolean) => void;
}) {
	const id = useId();
	if (keep && kept.length === 0) {
		return null;
	}
	return (
		<div className="flex items-start gap-3 text-sm">
			<Checkbox
				checked={keep}
				className="mt-0.5"
				disabled={disabled}
				id={id}
				onCheckedChange={onKeep}
			/>
			<label className="min-w-0" htmlFor={id}>
				Keep the other files of the current version
				<span className="block break-all text-muted-foreground text-xs">
					{keep
						? `${countLabel(kept.length, "file")} not in this upload: ${kept
								.map(({ path }) => path)
								.join(", ")}`
						: "They come off the servers with this version."}
				</span>
			</label>
		</div>
	);
}

function pillOf(check: PluginUploadCheck): { label: string; tone: Tone } {
	if (!check.ok) {
		return { label: "Cannot be saved", tone: "bad" };
	}
	return check.missing.length > 0
		? { label: "Check the warnings", tone: "wait" }
		: { label: "Ready", tone: "good" };
}

function whatHint({ existing, plugins }: PluginUploadCheck): string {
	if (existing) {
		return `The next version of ${existing.name}. It replaces ${versionText(existing)}, which stays kept.`;
	}
	return plugins.length > 0
		? "A new plugin. This is what its file says; nothing of it was run."
		: "New files without a plugin. The files a server has now come back when you remove the upload.";
}

/** Step two: what the upload is, before anything is saved. */
export function UploadPreview({
	check,
	disabled,
	keep,
	onKeep,
}: {
	check: PluginUploadCheck;
	disabled: boolean;
	keep: boolean;
	onKeep: (keep: boolean) => void;
}) {
	const pill = pillOf(check);
	const { existing } = check;
	const bad = check.files
		.filter(({ problem }) => problem)
		.map(({ name, problem }) => `${name}: ${problem}`);
	return (
		<Panel aria-label="What it is" className="space-y-4">
			<PanelTitle
				actions={
					<StatusPill dot tone={pill.tone}>
						{pill.label}
					</StatusPill>
				}
				hint={whatHint(check)}
				title="What it is"
			/>
			{check.plugins.length > 0 ? (
				<ul className="space-y-3">
					{check.plugins.map((plugin) => (
						<li key={plugin.file}>
							<PluginFacts plugin={plugin} />
						</li>
					))}
				</ul>
			) : null}
			{check.ok && check.plugins.length === 0 ? (
				<p className="text-sm">
					There is no plugin (.smx) in this upload, only files. A plugin reads
					them when it loads: reload it if a new map does not pick them up.
				</p>
			) : null}
			<Notes
				icon={CircleAlertIcon}
				items={[...check.problems, ...bad]}
				title="Fix this first"
				tone="bad"
			/>
			<Notes
				icon={TriangleAlertIcon}
				items={check.replaces}
				title="What it replaces"
				tone="wait"
			/>
			<Notes
				icon={TriangleAlertIcon}
				items={check.missing.map(({ text }) => text)}
				title="May be missing"
				tone="wait"
			/>
			{existing ? (
				<KeepFiles
					disabled={disabled}
					keep={keep}
					kept={check.kept}
					onKeep={onKeep}
				/>
			) : null}
		</Panel>
	);
}
