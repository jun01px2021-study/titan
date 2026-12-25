"use client";

import type {
	PluginUploadDetail,
	PluginUploadTargets,
} from "@hype/contracts/staff-plugin-uploads";
import { Button } from "@hype/ui/components/button";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

import { Panel, PanelTitle } from "@/components/admin/kit/surface";
import { ConfirmButton } from "@/components/core/confirm-button";

import { LeaveGuard } from "../leave-guard";
import { LoadError, SkeletonRows } from "../staff-list-parts";
import { TargetPicker } from "./target-picker";
import { sameTargets, targetsChange } from "./upload-model";
import { uploadsQuery } from "./upload-queries";

interface TargetsPanelProps {
	busy: boolean;
	canAdmin: boolean;
	onSave: (targets: PluginUploadTargets, onSaved: () => void) => void;
	upload: PluginUploadDetail;
}

/** Which servers, templates and game modes get the plugin. Saved on its own. */
export function UploadTargetsPanel(props: TargetsPanelProps) {
	return props.upload.sponsored ? (
		<Panel aria-label="Where it runs">
			<PanelTitle
				hint="A sponsor uploaded it for their server. It runs only there, and leaves when they no longer sponsor it."
				title="Where it runs"
			/>
		</Panel>
	) : (
		<TargetsPanel {...props} />
	);
}

function TargetsPanel({ busy, canAdmin, onSave, upload }: TargetsPanelProps) {
	const list = useQuery(uploadsQuery);
	/** What was picked here and is not saved yet. */
	const [draft, setDraft] = useState<PluginUploadTargets | null>(null);
	const options = list.data?.options;
	const targets = draft ?? upload.targets;
	const dirty = draft !== null && !sameTargets(draft, upload.targets);
	const locked = busy || upload.removed || !canAdmin;
	let hint = "Tick or clear, then save.";
	if (!canAdmin) {
		hint = "Only admins can change this.";
	} else if (upload.removed) {
		hint = "Put the plugin back to change this.";
	}
	return (
		<Panel aria-label="Where it runs">
			<PanelTitle hint={hint} title="Where it runs" />
			<div className="mt-3">
				{options ? (
					<TargetPicker
						disabled={locked}
						onChange={setDraft}
						options={options}
						targets={targets}
					/>
				) : null}
				{!options && list.error ? (
					<LoadError
						error={list.error}
						onRetry={() => list.refetch()}
						title="Could not load the servers"
					/>
				) : null}
				{options || list.error ? null : (
					<SkeletonRows className="h-10 rounded-lg" count={4} />
				)}
			</div>
			{dirty && options ? (
				<div className="mt-4 space-y-3">
					<p className="text-sm" role="status">
						{targetsChange(upload.targets, targets, options)}
					</p>
					<div className="flex flex-wrap gap-2">
						<Button
							busy={busy}
							onClick={() => setDraft(null)}
							variant="outline"
						>
							Discard
						</Button>
						<ConfirmButton
							busy={busy}
							confirmLabel="Save servers"
							description={targetsChange(upload.targets, targets, options)}
							onConfirm={() => onSave(targets, () => setDraft(null))}
							size="default"
							title={`Change where ${upload.name} runs?`}
							variant="default"
						>
							Save servers
						</ConfirmButton>
					</div>
				</div>
			) : null}
			<LeaveGuard
				description="Your choice of where it runs is not saved and is lost."
				dirty={dirty && canAdmin}
			/>
		</Panel>
	);
}
