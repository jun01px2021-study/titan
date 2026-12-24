// What a server's Files tab shows for each file: its name and folder, who puts
// it there, what is wrong with it, and the search, chips and sorts.
import {
	SERVER_FILE_KIND_LABELS,
	type ServerFile,
	type ServerFileKind,
} from "@hype/contracts/staff-server-files";

import {
	byNewest,
	type ListFilter,
	type ListSort,
} from "@/components/admin/kit/list-tools-rows";
import type { Tone } from "@/components/admin/kit/status-pill";

const KIND_ORDER: readonly ServerFileKind[] = [
	"gamedata",
	"translations",
	"configs",
	"data",
	"extensions",
	"cfg",
];

/** `gamedata/tf2.items.txt` is `tf2.items.txt` in `gamedata/`. */
export function fileParts(path: string): { folder: string; name: string } {
	const cut = path.lastIndexOf("/") + 1;
	return { folder: path.slice(0, cut), name: path.slice(cut) };
}

const byPath = (a: ServerFile, b: ServerFile): number =>
	KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind) ||
	a.path.localeCompare(b.path);

/** The chips above the list: trouble, uploads, then each kind the server has. */
export function fileFilters(
	files: readonly ServerFile[]
): ListFilter<ServerFile>[] {
	const waiting = files.some((f) => f.state !== "here");
	return [
		...(waiting
			? [
					{
						label: "Waiting",
						match: (f: ServerFile) => f.state !== "here",
						value: "waiting",
					},
				]
			: []),
		...(files.some((f) => f.upload)
			? [
					{
						label: "Uploaded",
						match: (f: ServerFile) => f.upload !== null,
						value: "uploaded",
					},
				]
			: []),
		...KIND_ORDER.filter((kind) => files.some((f) => f.kind === kind)).map(
			(kind) => ({
				label: SERVER_FILE_KIND_LABELS[kind],
				match: (f: ServerFile) => f.kind === kind,
				value: kind,
			})
		),
	];
}

export const FILE_SORTS: readonly ListSort<ServerFile>[] = [
	{ compare: byPath, label: "Folder", value: "folder" },
	{
		compare: (a, b) => byNewest(a.changedAt, b.changedAt) || byPath(a, b),
		label: "Changed last",
		value: "changed",
	},
	{
		compare: (a, b) => b.size - a.size || byPath(a, b),
		label: "Largest",
		value: "size",
	},
];

/** What the search reads. */
export const fileText = (f: ServerFile): string =>
	[f.path, SERVER_FILE_KIND_LABELS[f.kind], f.upload?.name ?? ""].join(" ");

/** Who puts the file there, for a file of no upload. */
export const ORIGIN_LABELS: Record<"server" | "titan", string> = {
	server: "Made on the server",
	titan: "Titan or SourceMod",
};

/** What is wrong with an uploaded file; null when the server has it. */
export function filePill(f: ServerFile): { label: string; tone: Tone } | null {
	switch (f.state) {
		case "missing":
			return { label: "Not there yet", tone: "wait" };
		case "different":
			return { label: "Not the uploaded file", tone: "wait" };
		default:
			return null;
	}
}
