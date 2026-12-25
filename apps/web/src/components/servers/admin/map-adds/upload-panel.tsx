"use client";

import { MAP_PARTS_KEPT_DAYS } from "@hype/contracts/staff-map-adds";
import { Button } from "@hype/ui/components/button";
import {
	Progress,
	ProgressLabel,
	ProgressValue,
} from "@hype/ui/components/progress";

import { useUnsavedGuard } from "@/components/admin/items/use-unsaved-guard";
import { Panel, PanelTitle } from "@/components/admin/kit/surface";
import { ConfirmButton, ConfirmDialog } from "@/components/core/confirm-button";
import { formatBytes } from "@/lib/format";

import type { MapUploadState } from "./use-parts-upload";

const LABEL: Record<Exclude<MapUploadState["phase"], "idle">, string> = {
	creating: "Checking the names",
	failed: "Stopped",
	sending: "Sending the files",
	starting: "All sent, starting",
};
const BUTTON = "h-11 px-4 md:h-9";

/** The upload that runs now: how far it is, and what to do when it stopped. */
export function UploadPanel({
	keptDays = MAP_PARTS_KEPT_DAYS,
	onCancel,
	onRetry,
	state,
}: {
	/** How long a stopped upload can go on. */
	keptDays?: number;
	onCancel: () => void;
	onRetry: () => void;
	state: MapUploadState;
}) {
	const { error, map, percent, phase, sent, total } = state;
	const guard = useUnsavedGuard(phase !== "idle");
	if (phase === "idle") {
		return null;
	}
	const failed = phase === "failed";
	return (
		<Panel aria-label="Upload" className="space-y-4">
			<PanelTitle
				hint={
					failed
						? "What was sent is kept. Try again sends only the rest."
						: "Keep this page open until the files are sent."
				}
				title={<span className="break-all">{map}</span>}
			/>
			<Progress value={percent}>
				<ProgressLabel>{LABEL[phase]}</ProgressLabel>
				<ProgressValue>
					{() =>
						total > 0
							? `${formatBytes(sent)} of ${formatBytes(total)}, ${percent}%`
							: null
					}
				</ProgressValue>
			</Progress>
			{failed ? (
				<p className="break-words text-destructive text-sm" role="alert">
					{error}
				</p>
			) : null}
			{phase === "starting" ? null : (
				<div className="flex flex-wrap gap-2">
					{failed ? (
						<Button className={BUTTON} onClick={onRetry} type="button">
							Try again
						</Button>
					) : null}
					<ConfirmButton
						className={BUTTON}
						confirmLabel="Stop the upload"
						description={`The map is not added. What was sent is kept for ${keptDays} days: you can go on from the list below.`}
						destructive
						onConfirm={onCancel}
						title={`Stop sending ${map}?`}
					>
						Cancel
					</ConfirmButton>
				</div>
			)}
			<ConfirmDialog
				confirmLabel="Stop the upload and leave"
				description={`The files are not all sent yet, so the map is not added. You can go on from the list on this page within ${keptDays} days.`}
				destructive
				onConfirm={guard.leave}
				onOpenChange={(open) => (open ? undefined : guard.stay())}
				open={guard.pending !== null}
				title="Leave while the map is being sent?"
			/>
		</Panel>
	);
}
