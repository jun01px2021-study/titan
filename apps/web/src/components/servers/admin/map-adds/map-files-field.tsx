"use client";

import { Button } from "@hype/ui/components/button";
import { cn } from "@hype/ui/lib/utils";
import { FileIcon, UploadIcon, XIcon } from "lucide-react";
import { useCallback, useRef, useState } from "react";

import { formatBytes } from "@/lib/format";

import { fileKey, mergeFiles } from "./upload-plan";

const REMOVE_BUTTON =
	"grid size-11 shrink-0 place-items-center rounded-lg text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring md:size-9";

/** Makes an element take dropped files; the button stays for the keyboard. */
function useFilesDrop(
	onFiles: (files: File[]) => void,
	onOver: (over: boolean) => void
) {
	return useCallback(
		(node: HTMLElement | null) => {
			if (!node) {
				return;
			}
			const over = (event: DragEvent) => {
				event.preventDefault();
				onOver(true);
			};
			const leave = () => onOver(false);
			const drop = (event: DragEvent) => {
				event.preventDefault();
				onOver(false);
				onFiles(Array.from(event.dataTransfer?.files ?? []));
			};
			node.addEventListener("dragover", over);
			node.addEventListener("dragleave", leave);
			node.addEventListener("drop", drop);
			return () => {
				node.removeEventListener("dragover", over);
				node.removeEventListener("dragleave", leave);
				node.removeEventListener("drop", drop);
			};
		},
		[onFiles, onOver]
	);
}

function ChosenFile({ file, onRemove }: { file: File; onRemove: () => void }) {
	return (
		<li className="flex min-h-11 items-center gap-3 rounded-lg bg-tint pl-3">
			<FileIcon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
			<span className="min-w-0 flex-1 break-all py-1.5 text-sm">
				{file.name}
			</span>
			<span className="shrink-0 text-muted-foreground text-xs tabular-nums">
				{formatBytes(file.size)}
			</span>
			<button
				aria-label={`Remove ${file.name}`}
				className={REMOVE_BUTTON}
				onClick={onRemove}
				type="button"
			>
				<XIcon aria-hidden className="size-4" />
			</button>
		</li>
	);
}

/** Drop or pick the files of one map; `problem` says why they cannot be sent. */
export function MapFilesField({
	files,
	hint = "The .bsp file, and its .nav and .pop files if it has them. Unpack a .zip or .bz2 first.",
	onChange,
	problem,
}: {
	files: readonly File[];
	/** Which files belong here. */
	hint?: string;
	onChange: (change: (files: readonly File[]) => readonly File[]) => void;
	/** "" while there is none. */
	problem: string;
}) {
	const [over, setOver] = useState(false);
	const picker = useRef<HTMLInputElement>(null);
	const add = useCallback(
		(added: File[]) => {
			if (added.length > 0) {
				onChange((old) => mergeFiles(old, added));
			}
		},
		[onChange]
	);
	const dropZone = useFilesDrop(add, setOver);
	return (
		<div className="space-y-3">
			<div
				className={cn(
					"flex flex-col items-center gap-2 rounded-xl bg-tint px-4 py-6 text-center transition-colors",
					over && "bg-tint-strong"
				)}
				ref={dropZone}
			>
				<UploadIcon aria-hidden className="size-6 text-muted-foreground" />
				<p className="font-medium text-sm">Drop the files of one map here</p>
				<p className="max-w-md text-muted-foreground text-sm">{hint}</p>
				<Button
					className="mt-1 h-11 px-4 md:h-9"
					onClick={() => picker.current?.click()}
					type="button"
					variant="outline"
				>
					Choose files
				</Button>
				<input
					aria-hidden
					className="hidden"
					multiple
					onChange={(event) => {
						add(Array.from(event.target.files ?? []));
						event.target.value = "";
					}}
					ref={picker}
					tabIndex={-1}
					type="file"
				/>
			</div>
			{files.length > 0 ? (
				<ul aria-label="Chosen files" className="space-y-1">
					{files.map((file) => (
						<ChosenFile
							file={file}
							key={fileKey(file.name)}
							onRemove={() =>
								onChange((old) => old.filter((other) => other !== file))
							}
						/>
					))}
				</ul>
			) : null}
			{problem ? (
				<p className="break-words text-destructive text-sm" role="alert">
					{problem}
				</p>
			) : null}
		</div>
	);
}
