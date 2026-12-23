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

import { EmptyState, Panel, PanelTitle } from "@/components/admin/kit/surface";
import { api, errorMessage, withQuery } from "@/lib/api-client";
import { countLabel } from "@/lib/format";
import { toast } from "@/lib/toast";

import { LoadError, SkeletonRows } from "../staff-list-parts";
import { FileEditor } from "./file-editor";
import { FileRow } from "./file-row";
import { hostApi, hostFilesQuery, useRefreshHost } from "./host-queries";
import { NameDialog } from "./name-dialog";

type Change =
	| { kind: "delete"; path: string }
	| { kind: "folder"; path: string }
	| { from: string; kind: "move"; to: string }
	| { files: File[]; kind: "upload" };

const DONE: Record<Change["kind"], string> = {
	delete: "Deleted",
	folder: "Folder made",
	move: "Renamed",
	upload: "Uploaded",
};

const joinPath = (dir: string, name: string) =>
	dir ? `${dir}/${name.trim()}` : name.trim();

/** Uploads go to the folder on screen; the other changes carry their own paths. */
function send(id: string, dir: string, change: Change) {
	if (change.kind === "upload") {
		const form = new FormData();
		for (const file of change.files) {
			form.append("files", file);
		}
		return api.post(
			withQuery(hostApi(id, "/files/upload"), { path: dir }),
			form
		);
	}
	if (change.kind === "delete") {
		return api.post(hostApi(id, "/files/delete"), { paths: [change.path] });
	}
	if (change.kind === "folder") {
		return api.post(hostApi(id, "/files/folder"), { path: change.path });
	}
	return api.post(hostApi(id, "/files/move"), {
		from: change.from,
		to: change.to,
	});
}

/** "Server files / cfg / sourcemod": each part opens that folder. */
function Crumbs({
	onGo,
	path,
}: {
	onGo: (path: string) => void;
	path: string;
}) {
	const parts = path ? path.split("/") : [];
	return (
		<nav
			aria-label="Folder"
			className="flex flex-wrap items-center gap-1 text-sm"
		>
			<button
				className="rounded font-medium outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
				onClick={() => onGo("")}
				type="button"
			>
				Server files
			</button>
			{parts.map((part, index) => {
				const to = parts.slice(0, index + 1).join("/");
				return (
					<span className="flex items-center gap-1" key={to}>
						<span aria-hidden className="text-muted-foreground">
							/
						</span>
						<button
							className="break-all rounded outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
							onClick={() => onGo(to)}
							type="button"
						>
							{part}
						</button>
					</span>
				);
			})}
		</nav>
	);
}

/** The server's files: browse folders, open text files, upload and tidy up. */
export function HostFiles({ canWrite, id }: { canWrite: boolean; id: string }) {
	const [dir, setDir] = useState("");
	const [open, setOpen] = useState<string | null>(null);
	const [naming, setNaming] = useState<HostFileEntry | "folder" | null>(null);
	const picker = useRef<HTMLInputElement>(null);
	const refresh = useRefreshHost(id);
	const files = useQuery(hostFilesQuery(id, dir));
	const change = useMutation({
		mutationFn: (next: Change) => send(id, dir, next),
		onError: (error) =>
			toast.error(errorMessage(error, "The server did not make the change")),
		onSuccess: (_data, next) => {
			toast.success(DONE[next.kind]);
			setNaming(null);
			refresh("files");
		},
	});
	if (open !== null) {
		return (
			<FileEditor
				canSave={canWrite}
				id={id}
				onClose={() => setOpen(null)}
				path={open}
			/>
		);
	}
	const upload = (list: FileList | null) => {
		const chosen = list ? [...list] : [];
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
		change.mutate({ files: chosen, kind: "upload" });
	};
	let body = <SkeletonRows className="h-11 rounded-lg" count={6} />;
	if (files.error) {
		body = (
			<LoadError
				error={files.error}
				onRetry={() => files.refetch()}
				title="Could not open this folder"
			/>
		);
	} else if (files.data && files.data.entries.length === 0) {
		body = (
			<EmptyState
				hint={dir ? "Upload files or make a folder." : undefined}
				icon={FolderOpenIcon}
				title="This folder is empty"
			/>
		);
	} else if (files.data) {
		body = (
			<ul>
				{files.data.entries.map((entry) => (
					<FileRow
						busy={change.isPending}
						canWrite={canWrite}
						entry={entry}
						id={id}
						key={entry.path}
						onDelete={() => change.mutate({ kind: "delete", path: entry.path })}
						onOpen={() =>
							entry.type === "directory"
								? setDir(entry.path)
								: setOpen(entry.path)
						}
						onRename={() => setNaming(entry)}
					/>
				))}
			</ul>
		);
	}
	const hidden = files.data?.hidden ?? 0;
	const renaming = naming !== null && naming !== "folder" ? naming : null;
	return (
		<Panel aria-label="Files" className="space-y-3">
			<PanelTitle
				actions={
					canWrite ? (
						<>
							<Button
								busy={change.isPending}
								onClick={() => setNaming("folder")}
								size="sm"
								variant="outline"
							>
								<FolderPlusIcon data-icon="inline-start" />
								New folder
							</Button>
							<Button
								busy={change.isPending}
								onClick={() => picker.current?.click()}
								size="sm"
								variant="outline"
							>
								{change.isPending ? (
									<Spinner />
								) : (
									<UploadIcon data-icon="inline-start" />
								)}
								Upload
							</Button>
							<input
								aria-hidden
								className="hidden"
								multiple
								onChange={(e) => {
									upload(e.target.files);
									e.target.value = "";
								}}
								ref={picker}
								tabIndex={-1}
								type="file"
							/>
						</>
					) : null
				}
				hint={
					hidden > 0
						? `${countLabel(hidden, "file")} with keys or passwords ${hidden === 1 ? "is" : "are"} not shown.`
						: "Open a text file to read or change it."
				}
				title="Files"
			/>
			<Crumbs onGo={setDir} path={dir} />
			{dir ? (
				<Button
					onClick={() => setDir(parentPath(dir))}
					size="xs"
					variant="ghost"
				>
					Up one folder
				</Button>
			) : null}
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
		</Panel>
	);
}

function titleOf(naming: HostFileEntry | "folder" | null): string | null {
	if (naming === null) {
		return null;
	}
	return naming === "folder" ? "New folder" : `Rename ${naming.name}`;
}
