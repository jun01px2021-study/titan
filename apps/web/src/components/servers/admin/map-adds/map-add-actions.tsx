"use client";

import type { MapAdd } from "@hype/contracts/staff-map-adds";
import { Button } from "@hype/ui/components/button";
import { useMutation } from "@tanstack/react-query";

import { ConfirmButton } from "@/components/core/confirm-button";
import { errorMessage } from "@/lib/api-client";
import { toast } from "@/lib/toast";

import {
	removeMapAdd,
	retryMapAdd,
	useKeepMapAdd,
	useRefreshMapAdds,
} from "./map-add-queries";
import { isAdded, stopText } from "./map-add-state";
import { ResumeButton } from "./resume-button";
import { unsentFiles } from "./upload-plan";
import type { MapUpload } from "./use-map-upload";

const BUTTON = "h-11 px-4 md:h-9";

/** This page sends the files of the add, or stopped at a problem. */
const isSending = (add: MapAdd, upload: MapUpload): boolean =>
	upload.state.id === add.id;

function missingText(add: MapAdd, upload: MapUpload): string {
	if (isSending(add, upload)) {
		return upload.state.phase === "failed"
			? "Sending its files stopped. See the top of this page."
			: `Its files are being sent, ${upload.state.percent}% so far.`;
	}
	if (!add.upload?.mine) {
		return `Its files are not all here yet. Only ${add.addedBy || "who added it"} can send the rest.`;
	}
	const unsent = unsentFiles(add.files, add.upload);
	return unsent.length > 0
		? `The upload was stopped, or runs in another tab. To go on, choose ${unsent.map(({ name }) => name).join(", ")} again: only the missing part is sent.`
		: "All its files are here, but the work was not started.";
}

/** Why nothing happens with an upload yet. */
export function MissingFiles({
	add,
	upload,
}: {
	add: MapAdd;
	upload: MapUpload;
}) {
	return (
		<p className="break-words text-sm">
			{missingText(add, upload)} Nothing went to a server.
		</p>
	);
}

/** What an admin can do with an add that is not finished. */
export function MapAddActions({
	add,
	upload,
}: {
	add: MapAdd;
	upload: MapUpload;
}) {
	const keep = useKeepMapAdd();
	const refresh = useRefreshMapAdds();
	const retry = useMutation({
		mutationFn: () => retryMapAdd(add.id),
		onError: (error) =>
			toast.error(errorMessage(error, "It could not be started again.")),
		onSuccess: keep,
	});
	const remove = useMutation({
		mutationFn: () => removeMapAdd(add.id),
		onError: (error) =>
			toast.error(errorMessage(error, "It could not be stopped.")),
		onSettled: refresh,
		onSuccess: () => {
			upload.forget(add.id);
			toast.success(`${add.map} is no longer being added.`);
		},
	});
	const there = add.upload?.mine ? add.upload : null;
	const canStop = !(isAdded(add) || isSending(add, upload));
	if (!(add.canRetry || canStop)) {
		return null;
	}
	return (
		<div className="flex flex-wrap gap-2 px-2 pt-1 pb-2 md:px-3">
			{add.canRetry ? (
				<Button
					aria-label={`Retry ${add.map}`}
					busy={retry.isPending}
					className={BUTTON}
					disabled={remove.isPending}
					onClick={() => retry.mutate()}
					type="button"
					variant="outline"
				>
					Retry
				</Button>
			) : null}
			{canStop && there ? (
				<ResumeButton
					disabled={upload.state.phase !== "idle"}
					files={add.files}
					map={add.map}
					onResume={(files) => upload.resume(add, there, files)}
					there={there}
				/>
			) : null}
			{canStop ? (
				<ConfirmButton
					busy={remove.isPending}
					className={BUTTON}
					confirmLabel="Stop adding it"
					description={stopText(add)}
					destructive
					label={`Stop adding ${add.map}`}
					onConfirm={() => remove.mutate()}
					title={`Stop adding ${add.map}?`}
				>
					Stop adding
				</ConfirmButton>
			) : null}
		</div>
	);
}
