"use client";

import type { MapAddUpload, NewMapFile } from "@hype/contracts/staff-map-adds";
import { Button } from "@hype/ui/components/button";
import { useRef, useState } from "react";

import { fileKey, resumeProblem, unsentFiles } from "./upload-plan";

/** Goes on with an upload that stopped, also after the page was closed. */
export function ResumeButton({
	disabled,
	files,
	map,
	onResume,
	there,
}: {
	/** Another upload runs on this page. */
	disabled: boolean;
	files: readonly NewMapFile[];
	map: string;
	/** Gets the chosen files that are not all at the server yet. */
	onResume: (files: readonly File[]) => void;
	there: MapAddUpload;
}) {
	const picker = useRef<HTMLInputElement>(null);
	const [problem, setProblem] = useState("");
	const unsent = unsentFiles(files, there);
	const goOn = (chosen: readonly File[]) => {
		const why = resumeProblem(unsent, chosen);
		setProblem(why);
		if (!why) {
			const wanted = new Set(unsent.map(({ name }) => name));
			onResume(chosen.filter(({ name }) => wanted.has(fileKey(name))));
		}
	};
	const choose = () => {
		if (unsent.length > 0) {
			picker.current?.click();
		} else {
			goOn([]);
		}
	};
	return (
		<>
			<Button
				aria-label={`Go on with ${map}`}
				className="h-11 px-4 md:h-9"
				disabled={disabled}
				onClick={choose}
				type="button"
				variant="outline"
			>
				{unsent.length > 0 ? "Choose the files and go on" : "Start now"}
			</Button>
			<input
				aria-hidden
				className="hidden"
				multiple
				onChange={(event) => {
					const chosen = Array.from(event.target.files ?? []);
					event.target.value = "";
					if (chosen.length > 0) {
						goOn(chosen);
					}
				}}
				ref={picker}
				tabIndex={-1}
				type="file"
			/>
			{problem ? (
				<p
					className="basis-full break-words text-destructive text-sm"
					role="alert"
				>
					{problem}
				</p>
			) : null}
		</>
	);
}
