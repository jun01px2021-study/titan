"use client";

import {
	formatBytes,
	type HostFileEntry,
} from "@hype/contracts/staff-server-hosts";
import { Button } from "@hype/ui/components/button";
import {
	DownloadIcon,
	FileIcon,
	FileTextIcon,
	FolderIcon,
	PencilIcon,
	Trash2Icon,
} from "lucide-react";

import { ConfirmButton } from "@/components/core/confirm-button";
import { DownloadStatus, fileClick } from "@/components/core/file-download";
import { withQuery } from "@/lib/api-client";
import { formatDateTime } from "@/lib/format";

import { hostApi } from "./host-queries";

function entryIcon(entry: HostFileEntry) {
	if (entry.type === "directory") {
		return FolderIcon;
	}
	return entry.editable ? FileTextIcon : FileIcon;
}

function entryNote(entry: HostFileEntry): string {
	const parts: string[] = [];
	if (entry.type === "file") {
		parts.push(formatBytes(entry.size));
	}
	if (entry.modifiedAt) {
		parts.push(formatDateTime(entry.modifiedAt));
	}
	return parts.join(" · ");
}

/** One file or folder: open it, and download, rename or delete it. */
export function FileRow({
	busy,
	canWrite,
	entry,
	id,
	onDelete,
	onOpen,
	onRename,
}: {
	busy: boolean;
	canWrite: boolean;
	entry: HostFileEntry;
	id: string;
	onDelete: () => void;
	onOpen: () => void;
	onRename: () => void;
}) {
	const Icon = entryIcon(entry);
	const folder = entry.type === "directory";
	const opens = folder || entry.editable;
	// Without the size: the page asks first, because the server may want a
	// "confirm it's you" (#484), and hands a large file to the browser then.
	const file = {
		href: withQuery(hostApi(id, "/files/download"), { path: entry.path }),
		name: entry.name,
	};
	const name = (
		<>
			<Icon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
			<span className="min-w-0 break-all">{entry.name}</span>
		</>
	);
	return (
		<li className="flex flex-wrap items-center gap-x-3 gap-y-1 border-border/60 border-b py-2 last:border-b-0">
			<div className="flex min-w-0 flex-1 basis-48 flex-col">
				{opens ? (
					<button
						className="flex items-center gap-2 rounded text-left font-medium text-sm outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
						onClick={onOpen}
						type="button"
					>
						{name}
					</button>
				) : (
					<span className="flex items-center gap-2 font-medium text-sm">
						{name}
					</span>
				)}
				<span className="pl-6 text-muted-foreground text-xs">
					{entryNote(entry)}
				</span>
			</div>
			<div className="flex items-center gap-1">
				{folder ? null : (
					<Button
						aria-label={`Download ${entry.name}`}
						nativeButton={false}
						onClick={fileClick(file)}
						render={<a download={file.name} href={file.href} />}
						size="icon-sm"
						variant="ghost"
					>
						<DownloadIcon />
					</Button>
				)}
				{canWrite ? (
					<>
						<Button
							aria-label={`Rename ${entry.name}`}
							disabled={busy}
							onClick={onRename}
							size="icon-sm"
							variant="ghost"
						>
							<PencilIcon />
						</Button>
						<ConfirmButton
							confirmLabel="Delete"
							description={
								folder
									? "The folder and everything in it are gone for good, unless a backup has them."
									: "The file is gone for good, unless a backup has it."
							}
							destructive
							disabled={busy}
							label={`Delete ${entry.name}`}
							onConfirm={onDelete}
							size="icon-sm"
							title={`Delete ${entry.name}?`}
							variant="ghost"
						>
							<Trash2Icon />
						</ConfirmButton>
					</>
				) : null}
			</div>
			{folder ? null : <DownloadStatus className="pl-6" file={file} />}
		</li>
	);
}
