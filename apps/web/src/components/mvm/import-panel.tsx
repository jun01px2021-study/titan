"use client";

// Opens an existing .pop file as a new Mission Maker draft (#919). Keys the
// editor has no field for are kept and written back unchanged on export.

import { Button } from "@hype/ui/components/button";
import { Label } from "@hype/ui/components/label";
import { Textarea } from "@hype/ui/components/textarea";
import { FileUpIcon } from "lucide-react";
import { type ChangeEvent, useId, useRef, useState } from "react";

import type { Mission } from "@/lib/mvm/mission";
import { importPop } from "@/lib/mvm/pop-import";

/** Files bigger than this are not popfiles. */
const MAX_BYTES = 2_000_000;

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
	const [error, setError] = useState<string | null>(null);

	const read = (source: string, fileName?: string) => {
		const result = importPop(source, { fileName, map });
		if (!result.ok) {
			setError(result.error);
			return;
		}
		setError(null);
		setText("");
		onImport(result.mission);
	};

	const onFile = async (event: ChangeEvent<HTMLInputElement>) => {
		const file = event.target.files?.[0];
		event.target.value = "";
		if (!file) {
			return;
		}
		if (file.size > MAX_BYTES) {
			setError("That file is too big to be a .pop file");
			return;
		}
		read(await file.text(), file.name);
	};

	return (
		<div className="grid gap-3 rounded-lg border bg-muted/30 p-4">
			<div className="grid gap-1.5">
				<Label htmlFor={id}>Paste a .pop file</Label>
				<Textarea
					className="max-h-72 font-mono text-xs"
					id={id}
					onChange={(event) => setText(event.target.value)}
					placeholder={"WaveSchedule\n{\n\tStartingCurrency 400\n\t...\n}"}
					rows={6}
					spellCheck={false}
					value={text}
				/>
			</div>
			{error ? <p className="text-destructive text-sm">{error}</p> : null}
			<div className="flex flex-wrap gap-2">
				<Button
					disabled={text.trim() === ""}
					onClick={() => read(text)}
					size="sm"
				>
					Open as a new draft
				</Button>
				<Button
					onClick={() => fileInput.current?.click()}
					size="sm"
					variant="outline"
				>
					<FileUpIcon data-icon="inline-start" />
					Choose a file
				</Button>
				<input
					accept=".pop,text/plain"
					aria-label="Choose a .pop file"
					className="hidden"
					onChange={onFile}
					ref={fileInput}
					type="file"
				/>
			</div>
			<p className="text-muted-foreground text-xs">
				The map and name come from the file name, such as
				mvm_bigrock_advanced1.pop. Keys without a field of their own stay in
				“Other keys” and are written back as they were.
			</p>
		</div>
	);
}
