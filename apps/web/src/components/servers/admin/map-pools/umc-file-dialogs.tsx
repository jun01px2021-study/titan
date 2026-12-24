"use client";

import { poolUmcLines } from "@hype/contracts/multimod-pool";
import { Button } from "@hype/ui/components/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@hype/ui/components/dialog";
import { Textarea } from "@hype/ui/components/textarea";
import { DownloadIcon } from "lucide-react";
import { useId, useMemo, useState } from "react";

import { CopyButton } from "@/components/core/copy-button";
import { saveBlob } from "@/lib/file-downloads";
import { countLabel } from "@/lib/format";

import { type PoolContent, readUmc, type UmcRead } from "./multimod-draft";
import { UmcImportField } from "./umc-import-field";

const FILE_NAME = "umc_mapcycle.txt";

/** Put the categories of a file in place of those of the pool. */
export function UmcImportDialog({
	content,
	onImport,
	onOpenChange,
	open,
}: {
	content: PoolContent;
	onImport: (read: UmcRead) => void;
	onOpenChange: (open: boolean) => void;
	open: boolean;
}) {
	const id = useId();
	const [text, setText] = useState("");
	const read = useMemo(() => readUmc(text), [text]);
	const now = content.categories.length;
	return (
		<Dialog onOpenChange={onOpenChange} open={open}>
			<DialogContent className="sm:max-w-lg">
				<form
					className="min-w-0 space-y-4"
					noValidate
					onSubmit={(e) => {
						e.preventDefault();
						if (read.categories.length > 0) {
							onImport(read);
							onOpenChange(false);
						}
					}}
				>
					<DialogHeader>
						<DialogTitle>Import a file</DialogTitle>
						<DialogDescription>
							{now > 0
								? `It takes the place of the ${countLabel(now, "category", "categories")} here, with their maps and options. `
								: ""}
							You can look at it before you save the pool.
						</DialogDescription>
					</DialogHeader>
					<UmcImportField
						id={id}
						label={FILE_NAME}
						onChange={setText}
						read={read}
						value={text}
					/>
					<DialogFooter>
						<Button
							onClick={() => onOpenChange(false)}
							type="button"
							variant="outline"
						>
							Cancel
						</Button>
						<Button disabled={read.categories.length === 0} type="submit">
							{now > 0 ? "Replace categories" : "Import"}
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	);
}

/** The file the pool makes, as it is on the page now. */
export function UmcPreviewDialog({
	content,
	dirty,
	onOpenChange,
	open,
}: {
	content: PoolContent;
	/** There are changes no server has yet. */
	dirty: boolean;
	onOpenChange: (open: boolean) => void;
	open: boolean;
}) {
	const { categories, maps } = content;
	const text = useMemo(
		() => `${poolUmcLines({ categories, maps }).join("\n")}\n`,
		[categories, maps]
	);
	return (
		<Dialog onOpenChange={onOpenChange} open={open}>
			<DialogContent className="sm:max-w-2xl">
				<DialogHeader>
					<DialogTitle>{FILE_NAME}</DialogTitle>
					<DialogDescription>
						{dirty
							? "With your changes that are not saved yet. "
							: "What servers with this pool get. "}
						{"Lines with // are switched off."}
					</DialogDescription>
				</DialogHeader>
				<Textarea
					aria-label={`Text of ${FILE_NAME}`}
					className="h-[min(28rem,50dvh)] resize-none whitespace-pre font-mono text-xs"
					readOnly
					spellCheck={false}
					value={text}
				/>
				<DialogFooter className="items-center">
					<CopyButton
						label="Copy the text"
						size="icon"
						value={text}
						variant="outline"
					/>
					<Button
						onClick={() =>
							saveBlob(new Blob([text], { type: "text/plain" }), FILE_NAME)
						}
					>
						<DownloadIcon data-icon="inline-start" />
						Download
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}
