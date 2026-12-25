"use client";

import { Button } from "@hype/ui/components/button";
import { Progress } from "@hype/ui/components/progress";
import { DownloadIcon } from "lucide-react";

import type { MakeFiles, StudioSave } from "./use-studio-save";

const STEP_WORDS = { making: "Making the file", sending: "Uploading" } as const;

const FORM_WORDS = {
	off: "Uploads are not available right now. Save the file, put it on a host you use and paste its link in the form.",
	use: "Use in my submission",
} as const;

/** In the Item Designer the picture is the item, and only an upload will do. */
const DESIGNER_WORDS = {
	off: "Uploads are not available right now, so the picture cannot be used. You can save it and use it later.",
	use: "Use this picture",
} as const;

/** The studio's last step: use the file in the submission, or keep it. */
export function SaveBar({
	designer = false,
	disabled = false,
	make,
	note,
	onUrls,
	save,
}: {
	/** In the Item Designer, not in the form. */
	designer?: boolean;
	disabled?: boolean;
	make: MakeFiles;
	/** What using it changes. */
	note: string;
	onUrls: (urls: string[]) => void;
	save: StudioSave;
}) {
	const { busy, state, uploads } = save;
	const working =
		state.step === "making" || state.step === "sending" ? state : null;
	const words = designer ? DESIGNER_WORDS : FORM_WORDS;
	const text = uploads === false ? words.off : note;
	return (
		<div className="grid gap-3 border-t pt-4">
			{working ? (
				<div className="flex items-center gap-3">
					<div className="grid flex-1 gap-1.5">
						<span className="text-sm" role="status">
							{STEP_WORDS[working.step]}
						</span>
						<Progress
							aria-label={STEP_WORDS[working.step]}
							value={Math.round(working.progress * 100)}
						/>
					</div>
					<Button onClick={save.stop} size="sm" type="button" variant="outline">
						Stop
					</Button>
				</div>
			) : null}
			{state.step === "failed" ? (
				<p className="text-destructive text-sm" role="alert">
					{state.message}
				</p>
			) : null}
			<p className="text-muted-foreground text-xs">{text}</p>
			<div className="flex flex-wrap justify-end gap-2">
				<Button
					busy={busy}
					disabled={disabled}
					onClick={() => save.keep(make)}
					type="button"
					variant={uploads === false ? "default" : "outline"}
				>
					<DownloadIcon aria-hidden />
					Save to this device
				</Button>
				{uploads === false ? null : (
					<Button
						busy={busy}
						disabled={disabled || uploads === null}
						onClick={() => save.send(make, onUrls)}
						type="button"
					>
						{words.use}
					</Button>
				)}
			</div>
		</div>
	);
}
