"use client";

import {
	formatBytes,
	HOST_UPLOAD_MAX_BYTES,
	type HostFileEntry,
	parentPath,
} from "@hype/contracts/staff-server-hosts";
import { Button } from "@hype/ui/components/button";
import { Spinner } from "@hype/ui/components/spinner";
import { useMutation, useQuery } from "@tanstack/react-query";
import { FolderOpenIcon, FolderPlusIcon, UploadIcon } from "lucide-react";
import { useRef, useState } from "react";

import {
	ListTools,
	NoListMatch,
	useListTools,
} from "@/components/admin/kit/list-tools";
import {
	byNewest,
	type ListSort,
} from "@/components/admin/kit/list-tools-rows";
import { EmptyState, Panel, PanelTitle } from "@/components/admin/kit/surface";
import { ConfirmDialog } from "@/components/core/confirm-button";
import { ApiError, errorMessage } from "@/lib/api-client";
import { countLabel } from "@/lib/format";
import { toast } from "@/lib/toast";

import { LoadError, SkeletonRows } from "../staff-list-parts";
import {
	type FileChange,
	fileChangeText,
	joinPath,
	sendFileChange,
	takenNames,
} from "./file-changes";
import { FileCrumbs } from "./file-crumbs";
import { FileRow } from "./file-row";
import { hostFilesQuery, useRefreshHost } from "./host-queries";
import { NameDialog } from "./name-dialog";

const SORTS: readonly ListSort<HostFileEntry>[] = [
	{ label: "Folders first", value: "name" },
	{
		compare: (a, b) => byNewest(a.modifiedAt, b.modifiedAt),
		label: "Newest first",
		value: "newest",
	},
	{
		compare: (a, b) => b.size - a.size,
		label: "Largest first",
		value: "largest",
	},
];

function titleOf(naming: HostFileEntry | "folder" | null): string | null {
	if (naming === null) {
		return null;
	}
	return naming === "folder" ? "New folder" : `Rename ${naming.name}`;
}

function FolderActions({
	busy,
	onFolder,
	onUpload,
}: {
	busy: boolean;
	onFolder: () => void;
	onUpload: (files: File[]) => void;
}) {
	const picker = useRef<HTMLInputElement>(null);
	return (
		<>
			<Button busy={busy} onClick={onFolder} size="sm" variant="outline">
				<FolderPlusIcon data-icon="inline-start" />
				New folder
			</Button>
			<Button
				busy={busy}
				onClick={() => picker.current?.click()}
				size="sm"
				variant="outline"
			>
				{busy ? <Spinner /> : <UploadIcon data-icon="inline-start" />}
				Upload
			</Button>
			<input
				aria-hidden
				className="hidden"
				multiple
				onChange={(e) => {
					onUpload([...(e.target.files ?? [])]);
					e.target.value = "";
				}}
				ref={picker}
				tabIndex={-1}
				type="file"
			/>
		</>
	);
}

/** One folder of the server: open what is in it, upload and tidy up. */
export function HostFiles({
	canWrite,
	dir,
	id,
}: {
	canWrite: boolean;
	dir: string;
	id: string;
}) {
	const [naming, setNaming] = useState<HostFileEntry | "folder" | null>(null);
	/** An upload over files that are already there, waiting for a yes. */
	const [replacing, setReplacing] = useState<{
		files: File[];
		what: string;
	} | null>(null);
	const refresh = useRefreshHost(id);
	const files = useQuery(hostFilesQuery(id, dir));
	const { shown, tools } = useListTools({
		rows: files.data?.entries,
		sorts: SORTS,
		textOf: (entry) => entry.name,
	});
	const change = useMutation({
		mutationFn: (next: FileChange) => sendFileChange(id, dir, next),
		onError: (error, next) => {
			const message = errorMessage(error, "The server did not make the change");
			if (
				next.kind === "upload" &&
				error instanceof ApiError &&
				error.code === "FILE_EXISTS"
			) {
				setReplacing({ files: next.files, what: message });
				refresh("files");
				return;
			}
			toast.error(message);
		},
		onSuccess: (answer, next) => {
			toast.success(fileChangeText(next, answer));
			setNaming(null);
			refresh("files");
		},
	});
	const upload = (chosen: File[]) => {
		if (chosen.length === 0) {
			return;
		}
		const total = chosen.reduce((sum, file) => sum + file.size, 0);
		if (total > HOST_UPLOAD_MAX_BYTES) {
			toast.error(
				`Upload at most ${formatBytes(HOST_UPLOAD_MAX_BYTES)} at a time.`
			);
			return;
		}
		const taken = takenNames(chosen, files.data?.entries ?? []);
		if (taken.length > 0) {
			setReplacing({
				files: chosen,
				what: `Already there: ${taken.join(", ")}`,
			});
			return;
		}
		change.mutate({ files: chosen, kind: "upload", replace: false });
	};
	let body = <SkeletonRows className="h-11 rounded-lg" count={6} />;
	if (files.data && files.data.entries.length === 0) {
		body = (
			<EmptyState
				hint={canWrite ? "Upload files or make a folder." : undefined}
				icon={FolderOpenIcon}
				title={
					files.data.hidden > 0
						? "Nothing to show in this folder"
						: "This folder is empty"
				}
			/>
		);
	} else if (files.data) {
		body = (
			<>
				<ListTools
					label="Search this folder"
					placeholder="File or folder name"
					tools={tools}
				/>
				{shown.length === 0 ? <NoListMatch noun="files" tools={tools} /> : null}
				<ul>
					{shown.map((entry) => (
						<FileRow
							busy={change.isPending}
							canWrite={canWrite}
							entry={entry}
							id={id}
							key={entry.path}
							onDelete={() =>
								change.mutate({ kind: "delete", path: entry.path })
							}
							onRename={() => setNaming(entry)}
						/>
					))}
				</ul>
			</>
		);
	} else if (files.error) {
		body = (
			<LoadError
				error={files.error}
				onRetry={() => files.refetch()}
				title="Could not open this folder"
			/>
		);
	}
	const hidden = files.data?.hidden ?? 0;
	const renaming = naming !== null && naming !== "folder" ? naming : null;
	return (
		<Panel aria-label="Files" className="space-y-3">
			<PanelTitle
				actions={
					canWrite ? (
						<FolderActions
							busy={change.isPending}
							onFolder={() => setNaming("folder")}
							onUpload={upload}
						/>
					) : null
				}
				hint={
					hidden > 0
						? `${countLabel(hidden, "file")} with keys or passwords ${hidden === 1 ? "is" : "are"} not shown.`
						: "Open a text file to read or change it."
				}
				title="Files"
			/>
			<FileCrumbs id={id} path={dir} />
			{body}
			<NameDialog
				action={renaming ? "Rename" : "Make folder"}
				busy={change.isPending}
				initial={renaming?.name ?? ""}
				onClose={() => setNaming(null)}
				onSave={(name) =>
					change.mutate(
						renaming
							? {
									from: renaming.path,
									kind: "move",
									to: joinPath(parentPath(renaming.path), name),
								}
							: { kind: "folder", path: joinPath(dir, name) }
					)
				}
				title={titleOf(naming)}
			/>
			<ConfirmDialog
				confirmLabel="Replace"
				description={`${replacing?.what ?? ""}. The old files are gone for good, unless a backup has them.`}
				destructive
				onConfirm={() => {
					if (replacing) {
						change.mutate({
							files: replacing.files,
							kind: "upload",
							replace: true,
						});
					}
				}}
				onOpenChange={(open) => (open ? undefined : setReplacing(null))}
				open={replacing !== null}
				title="Replace files?"
			/>
		</Panel>
	);
}
