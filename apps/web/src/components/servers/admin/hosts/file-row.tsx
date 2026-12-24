"use client";

import {
	formatBytes,
	HOST_EDIT_MAX_BYTES,
	type HostFileEntry,
} from "@hype/contracts/staff-server-hosts";
import { Button } from "@hype/ui/components/button";
import {
	DownloadIcon,
	FileIcon,
	FileTextIcon,
	FolderIcon,
	Link2Icon,
	PencilIcon,
	Trash2Icon,
} from "lucide-react";
import type { Route } from "next";
import Link from "next/link";

import { ConfirmButton } from "@/components/core/confirm-button";
import { DownloadStatus, fileClick } from "@/components/core/file-download";
import { withQuery } from "@/lib/api-client";
import { formatDateTime } from "@/lib/format";

import { hostPartHref } from "./host-links";
import { hostApi } from "./host-queries";

function entryIcon(entry: HostFileEntry) {
	if (entry.type === "directory") {
		return FolderIcon;
	}
	if (entry.type === "symlink") {
		return Link2Icon;
	}
	return entry.editable ? FileTextIcon : FileIcon;
}

function entryNote(entry: HostFileEntry): string {
	const parts: string[] = [];
	if (entry.type === "file") {
		parts.push(formatBytes(entry.size));
	} else if (entry.type === "symlink") {
		parts.push("Link to another file, not opened here");
	}
	if (entry.modifiedAt) {
		parts.push(formatDateTime(entry.modifiedAt));
	}
	return parts.join(" · ");
}

/** The page of a folder or of a text file the editor takes; null for the rest. */
function pageOf(id: string, entry: HostFileEntry): Route | null {
	if (entry.type === "directory") {
		return hostPartHref(id, "files", entry.path);
	}
	if (
		entry.type === "file" &&
		entry.editable &&
		entry.size <= HOST_EDIT_MAX_BYTES
	) {
		return hostPartHref(id, "edit", entry.path);
	}
	return null;
}

/** One file or folder: open it, and download, rename or delete it. */
export function FileRow({
	busy,
	canWrite,
	entry,
	id,
	onDelete,
	onRename,
}: {
	busy: boolean;
	canWrite: boolean;
	entry: HostFileEntry;
	id: string;
	onDelete: () => void;
	onRename: () => void;
}) {
	const Icon = entryIcon(entry);
	const folder = entry.type === "directory";
	const page = pageOf(id, entry);
	const downloads = entry.type === "file";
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
				{page ? (
					<Link
						className="flex items-center gap-2 rounded font-medium text-sm outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
						href={page}
						prefetch={false}
					>
						{name}
					</Link>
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
				{downloads ? (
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
				) : null}
				{canWrite ? (
					<>
						<Button
							aria-label={`Rename ${entry.name}`}
							busy={busy}
							onClick={onRename}
							size="icon-sm"
							variant="ghost"
						>
							<PencilIcon />
						</Button>
						<ConfirmButton
							busy={busy}
							confirmLabel="Delete"
							description={
								folder
									? "The folder and everything in it are gone for good, unless a backup has them."
									: "The file is gone for good, unless a backup has it."
							}
							destructive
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
			{downloads ? <DownloadStatus className="pl-6" file={file} /> : null}
		</li>
	);
}
