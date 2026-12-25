"use client";

import type { MissionTargetRow } from "@hype/contracts/staff-mission-pools";
// "Upload mission" on the mission pools (titantf/titan#690): one .pop file for
// a map we have. Its name says which map; the server checks what is in it.
import { missionTargetKey } from "@hype/contracts/staff-mission-pools";
import {
	MISSION_UPLOAD_TARGETS_MAX,
	MISSION_UPLOADS_PATH,
	type MissionUploadBody,
	type MissionUploadResult,
	missionMaps,
	planMissionFile,
} from "@hype/contracts/staff-mission-uploads";
import { Button } from "@hype/ui/components/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@hype/ui/components/dialog";
import { Spinner } from "@hype/ui/components/spinner";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { UploadIcon } from "lucide-react";
import { useId, useRef, useState } from "react";

import {
	resultLines,
	serversReached,
} from "@/components/admin/mission-submissions/submission-text";
import { TargetPicker } from "@/components/admin/mission-submissions/target-picker";
import { fixesOf } from "@/components/mvm/mission-review-text";
import { ReviewChecks } from "@/components/mvm/review-checks";
import { useFormErrors } from "@/hooks/use-form-errors";
import { api, errorMessage } from "@/lib/api-client";
import { countLabel, formatBytes } from "@/lib/format";
import { toast } from "@/lib/toast";

import { poolCatalogQuery } from "../map-pools/pool-queries";
import { missionListQuery, refreshMissionPools } from "./mission-queries";

const NOTHING_PICKED: ReadonlySet<string> = new Set();

function placesProblem(count: number): string | null {
	if (count === 0) {
		return "Pick where the mission plays.";
	}
	return count > MISSION_UPLOAD_TARGETS_MAX
		? `Pick up to ${MISSION_UPLOAD_TARGETS_MAX} places. "Everywhere" reaches every server at once.`
		: null;
}

export function UploadMissionDialog({
	onOpenChange,
	open,
	rows,
}: {
	onOpenChange: (open: boolean) => void;
	open: boolean;
	rows: readonly MissionTargetRow[];
}) {
	const base = useId();
	const fileId = `${base}-file`;
	const placesId = `${base}-places`;
	const input = useRef<HTMLInputElement>(null);
	const queryClient = useQueryClient();
	const form = useFormErrors();
	const [file, setFile] = useState<File | null>(null);
	const [picked, setPicked] = useState(NOTHING_PICKED);
	const catalog = useQuery({ ...poolCatalogQuery, enabled: open });
	const plan =
		file && catalog.data
			? planMissionFile(file, missionMaps(catalog.data))
			: null;
	const reached = serversReached(rows, picked);

	const upload = useMutation({
		mutationFn: async (chosen: File) =>
			api.post<MissionUploadResult>(MISSION_UPLOADS_PATH, {
				file: chosen.name,
				targets: rows
					.filter((row) => picked.has(missionTargetKey(row.target)))
					.map((row) => row.target),
				text: await chosen.text(),
			} satisfies MissionUploadBody),
		onError: (error) =>
			toast.error(errorMessage(error, "Could not upload the mission")),
		onSuccess: (result) => {
			toast.success(`Uploaded ${result.mission.name}`, {
				description: resultLines(result, rows).join(". "),
			});
			onOpenChange(false);
			refreshMissionPools(queryClient);
			for (const { queryKey } of [missionListQuery, poolCatalogQuery]) {
				queryClient.invalidateQueries({ queryKey });
			}
		},
	});
	const fixes = fixesOf(upload.error);

	const fileProblem = () => {
		if (!file) {
			return "Choose a .pop file.";
		}
		// Without the map list the server says what is wrong with the name.
		return plan?.problem ? `${plan.problem}.` : null;
	};
	const choose = (chosen: File | undefined) => {
		if (chosen) {
			setFile(chosen);
			upload.reset();
			form.clear(fileId);
		}
	};

	return (
		<Dialog onOpenChange={onOpenChange} open={open}>
			<DialogContent className="sm:max-w-lg">
				<form
					className="grid gap-4"
					noValidate
					onSubmit={form.onSubmit(
						() => file && upload.mutate(file),
						() => ({
							[fileId]: fileProblem(),
							[placesId]: placesProblem(picked.size),
						})
					)}
				>
					<DialogHeader>
						<DialogTitle>Upload a mission</DialogTitle>
						<DialogDescription>
							A .pop file for a map the servers have already. Its name starts
							with the name of that map. Servers get it by themselves and play
							it from their next map change.
						</DialogDescription>
					</DialogHeader>
					<fieldset
						className="grid min-w-0 gap-2 outline-none"
						id={fileId}
						tabIndex={-1}
					>
						<legend className="mb-2 font-medium text-sm">Mission file</legend>
						<div className="flex flex-wrap items-center gap-3">
							<Button
								className="h-11 md:h-9"
								disabled={upload.isPending}
								onClick={() => input.current?.click()}
								type="button"
								variant="outline"
							>
								<UploadIcon data-icon="inline-start" />
								{file ? "Choose another file" : "Choose a file"}
							</Button>
							{file ? (
								<p className="wrap-anywhere min-w-0 text-sm tabular-nums">
									{file.name}, {formatBytes(file.size)}
								</p>
							) : null}
						</div>
						<input
							accept=".pop"
							aria-hidden
							className="hidden"
							onChange={(event) => {
								choose(event.currentTarget.files?.[0]);
								// The same file can be chosen again after it was fixed.
								event.currentTarget.value = "";
							}}
							ref={input}
							tabIndex={-1}
							type="file"
						/>
						{plan?.map ? (
							<p className="wrap-anywhere text-muted-foreground text-sm">
								For the map {plan.map}
							</p>
						) : null}
						{form.error(fileId) ??
							(plan?.problem ? (
								<p className="wrap-anywhere text-destructive text-sm">
									{plan.problem}.
								</p>
							) : null)}
					</fieldset>
					<fieldset
						className="grid min-w-0 gap-2 outline-none"
						id={placesId}
						tabIndex={-1}
					>
						<legend className="mb-2 font-medium text-sm">Where it plays</legend>
						{rows.length > 0 ? (
							<TargetPicker
								onChange={(next) => {
									setPicked(next);
									form.clear(placesId);
								}}
								picked={picked}
								rows={rows}
							/>
						) : (
							<p className="text-muted-foreground text-sm">
								There are no servers to pick.
							</p>
						)}
						{form.error(placesId)}
						{picked.size > 0 ? (
							<p className="text-muted-foreground text-sm">
								Reaches {countLabel(reached.size, "server")}.
							</p>
						) : null}
					</fieldset>
					{fixes.length > 0 ? <ReviewChecks checks={fixes} /> : null}
					<DialogFooter>
						<Button
							onClick={() => onOpenChange(false)}
							type="button"
							variant="outline"
						>
							Cancel
						</Button>
						<Button busy={upload.isPending} type="submit">
							{upload.isPending ? <Spinner /> : null}
							Upload mission
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	);
}
