"use client";

import { useRef, useState } from "react";

import { CLIP_MAX_BYTES, CLIP_RULES } from "@/lib/studio/clip";
import {
	type Crop,
	type Shape,
	START_CROP,
	shapeSize,
} from "@/lib/studio/crop";
import { makeClip, makeStill } from "@/lib/studio/encode";
import type { StudioSource } from "@/lib/studio/source";

import { Choices } from "./choices";
import { CropBox } from "./crop-box";
import { CutRange } from "./cut-range";
import { SaveBar } from "./save-bar";
import { StudioShell } from "./studio-shell";
import type { StudioResult } from "./studio-types";
import { useCut } from "./use-cut";
import { type MakeFiles, useStudioSave } from "./use-studio-save";

const SHAPES: readonly { label: string; value: Shape }[] = [
	{ label: "Wide", value: "wide" },
	{ label: "Square", value: "square" },
	{ label: "Tall", value: "tall" },
	{ label: "As it is", value: "source" },
];

/** The longer side: a clip must fit the upload limit, a picture may be large. */
const CLIP_EDGE = 480;
const PICTURE_EDGE = 1600;

function ClipEditor({
	onDone,
	source,
}: {
	onDone: (result: StudioResult) => void;
	source: StudioSource;
}) {
	const canvas = useRef<HTMLCanvasElement>(null);
	const [crop, setCrop] = useState<Crop>(START_CROP);
	const [shape, setShape] = useState<Shape>("wide");
	const control = useCut(source, CLIP_RULES);
	const save = useStudioSave();
	const { cut, finding } = control;
	const moving = source.durationMs > 0;
	const out = shapeSize(shape, source, moving ? CLIP_EDGE : PICTURE_EDGE);

	const make: MakeFiles = async ({ onProgress, signal }) => [
		moving
			? await makeClip({
					crop,
					cut,
					maxBytes: CLIP_MAX_BYTES,
					onProgress,
					out,
					signal,
					source,
				})
			: await makeStill({ atMs: 0, crop, out, signal, source }),
	];

	return (
		<div className="grid gap-5">
			<CropBox
				canvas={canvas}
				crop={crop}
				cut={cut}
				moving={moving}
				onCrop={setCrop}
				out={out}
				source={source}
			/>
			<Choices
				label="Shape"
				onChange={setShape}
				options={SHAPES}
				value={shape}
			/>
			{moving ? <CutRange control={control} /> : null}
			<SaveBar
				disabled={finding}
				make={make}
				note={
					moving
						? "Adds the clip to your screenshots. Its size and quality are set for you, so it fits the 5 MB limit."
						: "Adds the picture to your screenshots."
				}
				onUrls={([image = ""]) => onDone({ file: image, image })}
				save={save}
			/>
		</div>
	);
}

/** A short clip that shows the submission: a taunt, a kill effect, a sound's
 * moment, a map. */
export function ClipStudio({
	onDone,
}: {
	onDone: (result: StudioResult) => void;
}) {
	return (
		<StudioShell
			hint="An MP4, WebM or MOV video up to 1 GB, or a GIF or picture up to 50 MB. A clip can be up to 10 seconds; the best 6 are picked for you."
			takesVideo
		>
			{(source) => <ClipEditor onDone={onDone} source={source} />}
		</StudioShell>
	);
}
