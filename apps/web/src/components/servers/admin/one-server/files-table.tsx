import {
	SERVER_FILE_KIND_LABELS,
	type ServerFile,
} from "@hype/contracts/staff-server-files";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@hype/ui/components/table";
import Link from "next/link";

import { StaffTime } from "@/components/admin/kit/staff-time";
import { StatusPill } from "@/components/admin/kit/status-pill";
import { formatBytes } from "@/lib/format";

import { uploadHref } from "../plugin-uploads/upload-queries";
import { fileParts, filePill, ORIGIN_LABELS } from "./files-model";

function FileRow({ file }: { file: ServerFile }) {
	const { folder, name } = fileParts(file.path);
	const pill = filePill(file);
	return (
		<TableRow>
			<TableCell className="max-w-0 whitespace-normal pl-4 md:w-[44%]">
				<span className="wrap-anywhere block font-medium">{name}</span>
				<span className="wrap-anywhere block font-mono text-muted-foreground text-xs">
					{folder}
				</span>
				<span className="block text-muted-foreground text-xs md:hidden">
					{formatBytes(file.size)}
				</span>
				{file.languages.length > 0 ? (
					<span className="wrap-anywhere block text-muted-foreground text-xs">
						Also in {file.languages.join(", ")}
					</span>
				) : null}
			</TableCell>
			<TableCell className="hidden text-muted-foreground md:table-cell">
				{SERVER_FILE_KIND_LABELS[file.kind]}
			</TableCell>
			<TableCell className="hidden text-muted-foreground tabular-nums md:table-cell">
				{formatBytes(file.size)}
			</TableCell>
			<TableCell className="hidden md:table-cell">
				<StaffTime date={file.changedAt} empty="Unknown" />
			</TableCell>
			<TableCell className="whitespace-normal pr-4 text-sm">
				<div className="flex flex-col items-start gap-1">
					{file.upload ? (
						<Link
							className="wrap-anywhere underline-offset-4 hover:underline focus-visible:underline"
							href={uploadHref(file.upload.id)}
						>
							{file.upload.name}
						</Link>
					) : (
						<span className="text-muted-foreground">
							{ORIGIN_LABELS[file.origin === "titan" ? "titan" : "server"]}
						</span>
					)}
					{pill ? (
						<StatusPill dot tone={pill.tone}>
							{pill.label}
						</StatusPill>
					) : null}
				</div>
			</TableCell>
		</TableRow>
	);
}

/**
 * A server's files: name and folder, kind, size, last change, and what puts it
 * there. On a phone the size goes under the name; kind and time hide.
 */
export function FilesTable({ files }: { files: readonly ServerFile[] }) {
	return (
		<Table className="table-fixed md:table-auto">
			<TableHeader>
				<TableRow>
					<TableHead className="pl-4">File</TableHead>
					<TableHead className="hidden md:table-cell">Kind</TableHead>
					<TableHead className="hidden md:table-cell">Size</TableHead>
					<TableHead className="hidden md:table-cell">Changed</TableHead>
					<TableHead className="w-40 pr-4 md:w-52">Comes from</TableHead>
				</TableRow>
			</TableHeader>
			<TableBody>
				{files.map((file) => (
					<FileRow file={file} key={file.path} />
				))}
			</TableBody>
		</Table>
	);
}
