// The files an admin picked or dropped for a plugin upload: each with the path
// it came with, so a dropped folder keeps its gamedata/, configs/ and so on.
import {
	isUploadRoot,
	UPLOAD_ROOTS,
	type UploadRoot,
} from "@hype/contracts/plugin-upload-paths";

export interface PickedFile {
	file: File;
	/** As it is sent: `rocket/gamedata/rocket.txt`, or just a file name. */
	path: string;
}

/** Folders to choose for a file that is not a plugin. */
export const FOLDER_CHOICES: readonly UploadRoot[] = UPLOAD_ROOTS.filter(
	(root) => root !== "plugins"
);

/** Files of a file input or a folder input. */
export const pickedFrom = (files: Iterable<File>): PickedFile[] =>
	[...files].map((file) => ({
		file,
		path: file.webkitRelativePath || file.name,
	}));

/** Adds files; one with the same path takes the place of the old one. */
export function addPicked(
	old: readonly PickedFile[],
	added: readonly PickedFile[]
): PickedFile[] {
	const out = new Map(old.map((picked) => [picked.path, picked]));
	for (const picked of added) {
		out.set(picked.path, picked);
	}
	return [...out.values()];
}

/** Changes when a file, its content or its place does. */
export const pickedKey = (files: readonly PickedFile[]): string =>
	JSON.stringify(
		files.map(({ file, path }) => [path, file.size, file.lastModified])
	);

export const pickedBytes = (files: readonly PickedFile[]): number =>
	files.reduce((sum, { file }) => sum + file.size, 0);

/** The folder of a placed file; null while it has none. */
export function folderOf(path: string | null): UploadRoot | null {
	const [first = ""] = (path ?? "").split("/");
	return isUploadRoot(first) ? first : null;
}

/** The path to send for a file once staff pick its folder. */
export function movedTo(
	root: UploadRoot,
	sent: string,
	placed: string | null
): string {
	const inside = placed?.split("/").slice(1).join("/");
	return `${root}/${inside || (sent.split("/").at(-1) ?? sent)}`;
}

const readFile = (entry: FileSystemFileEntry) =>
	new Promise<File>((resolve, reject) => {
		entry.file(resolve, reject);
	});

const readBatch = (reader: FileSystemDirectoryReader) =>
	new Promise<FileSystemEntry[]>((resolve, reject) => {
		reader.readEntries(resolve, reject);
	});

/** One dropped file or folder, with everything in it. Stops at `left` files. */
async function walk(
	entry: FileSystemEntry,
	folder: string,
	out: PickedFile[],
	max: number
): Promise<void> {
	if (out.length >= max) {
		return;
	}
	const path = `${folder}${entry.name}`;
	if (entry.isFile) {
		out.push({ file: await readFile(entry as FileSystemFileEntry), path });
		return;
	}
	const reader = (entry as FileSystemDirectoryEntry).createReader();
	// A browser hands a folder out in batches; an empty batch is the end.
	let batch = await readBatch(reader);
	while (batch.length > 0 && out.length < max) {
		for (const child of batch) {
			// biome-ignore lint/performance/noAwaitInLoops: in order, so the limit holds
			await walk(child, `${path}/`, out, max);
		}
		batch = await readBatch(reader);
	}
}

/** Files and folders of a drop. */
export async function pickedFromDrop(
	data: DataTransfer,
	max: number
): Promise<PickedFile[]> {
	// Both are read now: the browser empties the drop after the event.
	const files = [...data.files];
	const entries = [...data.items].flatMap((item) => {
		const entry = item.kind === "file" ? item.webkitGetAsEntry() : null;
		return entry ? [entry] : [];
	});
	if (entries.length === 0) {
		return pickedFrom(files);
	}
	const out: PickedFile[] = [];
	for (const entry of entries) {
		// biome-ignore lint/performance/noAwaitInLoops: in order, so the limit holds
		await walk(entry, "", out, max);
	}
	return out;
}
