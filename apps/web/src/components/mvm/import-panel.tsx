"use client";

// Opens existing .pop files as a new Mission Maker draft (#919). Keys the
// editor has no field for are kept and written back unchanged on export. What
// had to be put right, and template files that are not there, are shown first.

import { Button } from "@hype/ui/components/button";
import { Label } from "@hype/ui/components/label";
import { Spinner } from "@hype/ui/components/spinner";
import { Textarea } from "@hype/ui/components/textarea";
import { useMutation } from "@tanstack/react-query";
import { FileUpIcon } from "lucide-react";
import { type ChangeEvent, useId, useRef, useState } from "react";

import type { Mission } from "@/lib/mvm/mission";
import {
	hasNews,
	type OpenedPop,
	openPop,
	type PopSource,
	readPopFiles,
} from "@/lib/mvm/open-files";

import { TOUCH_ROW } from "./touch";

/** A mission that is read, but not opened before its maker has seen this. */
interface Review extends OpenedPop {
	source: PopSource;
}

function ReviewNotes({ mended, missing }: OpenedPop) {
	return (
		<div className="grid gap-3 text-sm">
			{mended.length > 0 ? (
				<div className="grid gap-1.5">
					<p className="font-medium">Changed to open this file</p>
					<ul className="grid max-h-48 list-disc gap-1 overflow-y-auto pl-5">
						{[...new Set(mended)].map((line) => (
							<li className="wrap-anywhere" key={line}>
								{line}
							</li>
						))}
					</ul>
				</div>
			) : null}
			{missing.length > 0 ? (
				<div className="grid gap-1.5">
					<p className="font-medium">Template files that are not in TF2</p>
					<p className="wrap-anywhere text-muted-foreground">
						{missing.join(", ")}
					</p>
					<p className="text-muted-foreground">
						Add them to put their robots in the mission. Without them, those
						robots only work on a server that has the files, and the mission
						cannot be sent in for Titan's servers.
					</p>
				</div>
			) : null}
		</div>
	);
}

export function ImportPanel({
	map,
	onImport,
}: {
	/** The map to use when the file name does not name one. */
	map: string;
	onImport: (mission: Mission) => void;
}) {
	const id = useId();
	const fileInput = useRef<HTMLInputElement>(null);
	const [text, setText] = useState("");
	const [review, setReview] = useState<Review | null>(null);
	const load = useMutation({
		mutationFn: async ({
			chosen,
			...source
		}: PopSource & { chosen: readonly File[] }): Promise<Review> => {
			const added = await readPopFiles(chosen);
			const all = { ...source, files: new Map([...source.files, ...added]) };
			return { ...(await openPop(all)), source: all };
		},
	});

	const open = (mission: Mission) => {
		setReview(null);
		setText("");
		onImport(mission);
	};
	const read = (source: PopSource, chosen: readonly File[] = []) =>
		load.mutate(
			{ ...source, chosen },
			{
				onSuccess: (opened) =>
					hasNews(opened) ? setReview(opened) : open(opened.mission),
			}
		);
	const cancel = () => {
		setReview(null);
		load.reset();
	};

	const onFiles = (event: ChangeEvent<HTMLInputElement>) => {
		const chosen = [...(event.target.files ?? [])];
		event.target.value = "";
		if (chosen.length > 0) {
			read(review?.source ?? { files: new Map(), map, pasted: null }, chosen);
		}
	};
	const canAdd = !review || review.missing.length > 0;

	return (
		<div className="grid gap-3 rounded-xl bg-muted/50 p-4">
			{review ? (
				<ReviewNotes {...review} />
			) : (
				<div className="grid gap-1.5">
					<Label htmlFor={id}>Paste a .pop file</Label>
					<Textarea
						className="max-h-72 text-xs"
						id={id}
						onChange={(event) => setText(event.target.value)}
						rows={6}
						spellCheck={false}
						value={text}
					/>
				</div>
			)}
			{load.error ? (
				<p className="wrap-anywhere text-destructive text-sm" role="alert">
					{load.error.message}
				</p>
			) : null}
			<div className="flex flex-wrap gap-2">
				<Button
					className={TOUCH_ROW}
					disabled={load.isPending || (!review && text.trim() === "")}
					onClick={() =>
						review
							? open(review.mission)
							: read({ files: new Map(), map, pasted: text })
					}
					size="sm"
				>
					{load.isPending ? <Spinner /> : null}
					Open as a new draft
				</Button>
				{canAdd ? (
					<Button
						className={TOUCH_ROW}
						disabled={load.isPending}
						onClick={() => fileInput.current?.click()}
						size="sm"
						variant="outline"
					>
						<FileUpIcon data-icon="inline-start" />
						{review ? "Add the files" : "Choose files"}
					</Button>
				) : null}
				{review ? (
					<Button
						className={TOUCH_ROW}
						onClick={cancel}
						size="sm"
						variant="ghost"
					>
						Cancel
					</Button>
				) : null}
				<input
					accept=".pop,text/plain"
					aria-label="Choose .pop files"
					className="hidden"
					multiple
					onChange={onFiles}
					ref={fileInput}
					type="file"
				/>
			</div>
			{review ? null : (
				<p className="text-muted-foreground text-xs">
					The map and name come from the file name, such as
					mvm_bigrock_advanced1.pop. Choose a mission's own template files along
					with it. Keys without a field of their own stay in “Other keys” and
					are written back as they were.
				</p>
			)}
		</div>
	);
}
