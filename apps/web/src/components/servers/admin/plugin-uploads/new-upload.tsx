"use client";

import {
	type PluginUploadCheck,
	type PluginUploadOptions,
	serversOfTargets,
} from "@hype/contracts/staff-plugin-uploads";
import { Button } from "@hype/ui/components/button";
import { Spinner } from "@hype/ui/components/spinner";
import { useQuery } from "@tanstack/react-query";
import { SaveIcon } from "lucide-react";
import { useRouter } from "next/navigation";

import { useUnsavedGuard } from "@/components/admin/items/use-unsaved-guard";
import { Panel, PanelTitle, StaffPage } from "@/components/admin/kit/surface";
import { ConfirmDialog } from "@/components/core/confirm-button";
import { countLabel } from "@/lib/format";

import { LoadError, SkeletonRows } from "../staff-list-parts";
import { TargetPicker } from "./target-picker";
import { BackToUploads } from "./upload-actions";
import { UploadFiles } from "./upload-files";
import { UploadPreview } from "./upload-preview";
import { uploadHref, uploadsQuery } from "./upload-queries";
import { type UploadDraft, useUploadDraft } from "./use-upload-draft";

/** What Save does now, or what is still in its way. */
function saveText(
	check: PluginUploadCheck | undefined,
	servers: number
): string {
	if (!check) {
		return "Checking the files.";
	}
	if (!check.ok) {
		return "Fix what is marked above to save.";
	}
	return servers > 0
		? `Goes to ${countLabel(servers, "server")} and loads at each one's next map change.`
		: "No server is picked: it is saved, and runs nowhere yet.";
}

/** What the server says about the picked files. */
function CheckResult({ draft }: { draft: UploadDraft }) {
	const { check, query } = draft;
	if (query.error) {
		return (
			<LoadError
				error={query.error}
				onRetry={() => query.refetch()}
				title="Could not check the files"
			/>
		);
	}
	// While a changed set is checked, the last answer stays on screen.
	return check ? (
		<UploadPreview
			check={check}
			disabled={draft.busy}
			keep={draft.keep}
			onKeep={draft.setKeep}
		/>
	) : (
		<SkeletonRows className="h-32 rounded-xl" count={1} />
	);
}

function WherePanel({
	draft,
	error,
	onRetry,
	options,
}: {
	draft: UploadDraft;
	error: unknown;
	onRetry: () => void;
	options: PluginUploadOptions | undefined;
}) {
	let body = <SkeletonRows className="h-10 rounded-lg" count={4} />;
	if (options) {
		body = (
			<TargetPicker
				disabled={draft.busy}
				onChange={draft.setPicked}
				options={options}
				targets={draft.targets}
			/>
		);
	} else if (error) {
		body = (
			<LoadError
				error={error}
				onRetry={onRetry}
				title="Could not load the servers"
			/>
		);
	}
	return (
		<Panel aria-label="Where it runs">
			<PanelTitle
				hint="Pick single servers, server templates or game modes. You can change this later."
				title="Where it runs"
			/>
			<div className="mt-3">{body}</div>
		</Panel>
	);
}

/** Above the tab bar on a phone: what Save does, and the button. */
function SaveBar({
	draft,
	options,
}: {
	draft: UploadDraft;
	options: PluginUploadOptions | undefined;
}) {
	const { busy, check, query, targets } = draft;
	const checking = query.isFetching;
	const ready = check?.ok === true && !checking && !query.error;
	const servers = options ? serversOfTargets(targets, options).length : 0;
	const text = query.error
		? "Check the files again to save."
		: saveText(checking ? undefined : check, servers);
	return (
		<div className="sticky bottom-[calc(4.25rem+env(safe-area-inset-bottom))] z-20 pb-3 md:bottom-0">
			<div className="flex flex-col gap-3 rounded-xl bg-popover/95 p-3 shadow-lg backdrop-blur sm:flex-row sm:items-center sm:justify-between">
				<p
					aria-live="polite"
					className="min-w-0 text-muted-foreground text-sm"
					role="status"
				>
					{text}
				</p>
				<Button
					busy={busy}
					className="shrink-0"
					disabled={!(ready && options)}
					onClick={draft.save}
				>
					{busy ? <Spinner /> : <SaveIcon data-icon="inline-start" />}
					{check?.existing ? "Save this version" : "Save plugin"}
				</Button>
			</div>
		</div>
	);
}

/** Upload a plugin, or its next version: files, preview, servers, save. */
export function NewUpload() {
	const router = useRouter();
	const list = useQuery(uploadsQuery);
	const draft = useUploadDraft((upload) =>
		router.replace(uploadHref(upload.id))
	);
	// Once saved there is nothing left to lose.
	const guard = useUnsavedGuard(draft.files.length > 0 && !draft.busy);
	const options = list.data?.options;
	return (
		<StaffPage
			actions={<BackToUploads />}
			description="Check a plugin and its files, pick its servers and save. It loads at each server's next map change."
			title="Upload a plugin"
		>
			<UploadFiles
				check={draft.check}
				disabled={draft.busy}
				files={draft.files}
				onAdd={draft.add}
				onMove={draft.move}
				onRemove={draft.remove}
			/>
			{draft.tooMuch ? (
				<p className="text-destructive text-sm" role="alert">
					{draft.tooMuch}
				</p>
			) : null}
			{draft.sending ? (
				<>
					<CheckResult draft={draft} />
					{draft.check?.ok ? (
						<WherePanel
							draft={draft}
							error={list.error}
							onRetry={() => list.refetch()}
							options={options}
						/>
					) : null}
					<SaveBar draft={draft} options={options} />
				</>
			) : null}
			<ConfirmDialog
				confirmLabel="Leave without saving"
				description="The picked files are not saved."
				destructive
				onConfirm={guard.leave}
				onOpenChange={(open) => (open ? undefined : guard.stay())}
				open={guard.pending !== null}
				title="Leave without saving?"
			/>
		</StaffPage>
	);
}
