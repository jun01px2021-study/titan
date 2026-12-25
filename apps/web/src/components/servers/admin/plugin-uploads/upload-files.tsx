"use client";

import {
	PLUGIN_UPLOAD_MAX_BYTES,
	PLUGIN_UPLOAD_MAX_FILES,
} from "@hype/contracts/plugin-upload-paths";
import type { PluginUploadCheck } from "@hype/contracts/staff-plugin-uploads";
import { formatBytes } from "@hype/contracts/staff-server-hosts";
import { Button } from "@hype/ui/components/button";
import { cn } from "@hype/ui/lib/utils";
import { FolderOpenIcon, UploadIcon, XIcon } from "lucide-react";
import { useRef, useState } from "react";

import { Panel, PanelTitle } from "@/components/admin/kit/surface";
import { SimpleSelect } from "@/components/admin/simple-select";
import { errorMessage } from "@/lib/api-client";
import { toast } from "@/lib/toast";

import {
	FOLDER_CHOICES,
	folderOf,
	movedTo,
	type PickedFile,
	pickedFrom,
	pickedFromDrop,
} from "./picked-files";

type CheckedFile = PluginUploadCheck["files"][number];

const SMX_RE = /\.smx$/i;
const FOLDER_OPTIONS = FOLDER_CHOICES.map((root) => ({
	label: root,
	value: root,
}));
/** A file without a place yet: `plugins` is never one of the choices. */
const NO_FOLDER_OPTIONS = [
	{ label: "Pick a folder", value: "plugins" as const },
	...FOLDER_OPTIONS,
];

interface DropWords {
	/** What to choose, on a phone. */
	choose: string;
	/** What to drop or choose, where files can be dropped. */
	drop: string;
	/** What happens to the source. */
	note: string;
}

/** A place to drop files or a folder, with buttons for both. */
function DropZone({
	choose,
	disabled,
	drop: dropText,
	note,
	onAdd,
}: DropWords & {
	disabled: boolean;
	onAdd: (files: PickedFile[]) => void;
}) {
	const [over, setOver] = useState(false);
	const files = useRef<HTMLInputElement>(null);
	const folder = useRef<HTMLInputElement | null>(null);
	const drop = async (data: DataTransfer) => {
		try {
			// One more than allowed, so too many files are said, not cut off.
			onAdd(await pickedFromDrop(data, PLUGIN_UPLOAD_MAX_FILES + 1));
		} catch (error) {
			toast.error(errorMessage(error, "Could not read the dropped files"));
		}
	};
	const take = (input: HTMLInputElement) => {
		onAdd(pickedFrom(input.files ?? []));
		input.value = "";
	};
	return (
		// biome-ignore lint/a11y/noNoninteractiveElementInteractions: a place to drop files; the two buttons do the same
		<section
			aria-label="Drop files here"
			className={cn(
				"mt-3 flex flex-col items-center gap-3 rounded-xl bg-tint px-4 py-8 text-center transition-colors",
				over && "bg-tint-strong ring-2 ring-ring"
			)}
			onDragLeave={() => setOver(false)}
			onDragOver={(event) => {
				event.preventDefault();
				setOver(!disabled);
			}}
			onDrop={(event) => {
				event.preventDefault();
				setOver(false);
				if (!disabled) {
					drop(event.dataTransfer);
				}
			}}
		>
			<p className="text-sm">
				<span className="hidden md:inline">{dropText}</span>
				<span className="md:hidden">{choose}</span>
			</p>
			<div className="flex flex-wrap justify-center gap-2">
				<Button
					disabled={disabled}
					onClick={() => files.current?.click()}
					variant="outline"
				>
					<UploadIcon data-icon="inline-start" />
					Choose files
				</Button>
				<Button
					className="hidden md:inline-flex"
					disabled={disabled}
					onClick={() => folder.current?.click()}
					variant="outline"
				>
					<FolderOpenIcon data-icon="inline-start" />
					Choose a folder
				</Button>
			</div>
			<p className="text-muted-foreground text-xs">
				Up to {PLUGIN_UPLOAD_MAX_FILES} files and{" "}
				{formatBytes(PLUGIN_UPLOAD_MAX_BYTES)} together. {note}
			</p>
			<input
				aria-hidden
				className="hidden"
				multiple
				onChange={(event) => take(event.currentTarget)}
				ref={files}
				tabIndex={-1}
				type="file"
			/>
			<input
				aria-hidden
				className="hidden"
				multiple
				onChange={(event) => take(event.currentTarget)}
				ref={(node) => {
					node?.setAttribute("webkitdirectory", "");
					folder.current = node;
				}}
				tabIndex={-1}
				type="file"
			/>
		</section>
	);
}

/** One picked file: where it goes, or why it cannot. */
function FileLine({
	checked,
	disabled,
	onMove,
	onRemove,
	picked,
}: {
	checked: CheckedFile | undefined;
	disabled: boolean;
	onMove: (path: string) => void;
	onRemove: () => void;
	picked: PickedFile;
}) {
	const placed = checked?.path ?? null;
	const canMove =
		checked !== undefined && !checked.skipped && !SMX_RE.test(picked.path);
	return (
		<li className="flex flex-wrap items-center gap-x-3 gap-y-2 py-2.5">
			<div className="min-w-0 flex-1 basis-52">
				<p className="break-all font-mono text-sm">{placed ?? picked.path}</p>
				<p
					className={cn(
						"text-xs",
						checked?.problem ? "text-destructive" : "text-muted-foreground"
					)}
				>
					{checked?.problem ??
						checked?.skipped ??
						formatBytes(picked.file.size)}
				</p>
			</div>
			<div className="flex shrink-0 items-center gap-1">
				{canMove ? (
					<SimpleSelect
						aria-label={`Folder of ${picked.path}`}
						onChange={(root) => onMove(movedTo(root, picked.path, placed))}
						options={placed ? FOLDER_OPTIONS : NO_FOLDER_OPTIONS}
						size="sm"
						value={folderOf(placed) ?? "plugins"}
					/>
				) : null}
				<Button
					aria-label={`Leave out ${picked.path}`}
					disabled={disabled}
					onClick={onRemove}
					size="icon-sm"
					variant="ghost"
				>
					<XIcon />
				</Button>
			</div>
		</li>
	);
}

/** The place to drop files, then each picked file with its folder. */
export function UploadFilesField({
	checked,
	disabled,
	files,
	onAdd,
	onMove,
	onRemove,
	...words
}: DropWords & {
	checked: readonly CheckedFile[] | undefined;
	disabled: boolean;
	files: readonly PickedFile[];
	onAdd: (files: PickedFile[]) => void;
	onMove: (from: string, to: string) => void;
	onRemove: (path: string) => void;
}) {
	const byName = new Map(checked?.map((file) => [file.name, file]));
	return (
		<>
			<DropZone {...words} disabled={disabled} onAdd={onAdd} />
			{files.length > 0 ? (
				<ul className="mt-3">
					{files.map((picked) => (
						<FileLine
							checked={byName.get(picked.path)}
							disabled={disabled}
							key={picked.path}
							onMove={(to) => onMove(picked.path, to)}
							onRemove={() => onRemove(picked.path)}
							picked={picked}
						/>
					))}
				</ul>
			) : null}
		</>
	);
}

/** Step one: the files, each in the folder it goes to. */
export function UploadFiles({
	check,
	...field
}: {
	check: PluginUploadCheck | undefined;
	disabled: boolean;
	files: readonly PickedFile[];
	onAdd: (files: PickedFile[]) => void;
	onMove: (from: string, to: string) => void;
	onRemove: (path: string) => void;
}) {
	return (
		<Panel aria-label="Files">
			<PanelTitle
				hint="Each file goes in its folder under addons/sourcemod on the server. Pick another folder when one is wrong."
				title="Files"
			/>
			<UploadFilesField
				{...field}
				checked={check?.files}
				choose="Choose a plugin (.smx) with its files, or only the files."
				drop="Drop a plugin (.smx), its whole folder, or only its gamedata, phrases or configs here, or choose:"
				note="Source code is left out."
			/>
		</Panel>
	);
}
