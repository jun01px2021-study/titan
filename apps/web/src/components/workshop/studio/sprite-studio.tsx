"use client";

import { Button } from "@hype/ui/components/button";
import { type RefObject, useRef, useState } from "react";

import { SpritePreview } from "@/components/items/preview/sprite-preview";
import { WallScene } from "@/components/tf2-scene/wall/wall-scene";
import { clampSelection } from "@/lib/audio/selection";
import { CLIP_MAX_BYTES, SPRITE_RULES } from "@/lib/studio/clip";
import { type Crop, START_CROP } from "@/lib/studio/crop";
import { makeClip, makeStill } from "@/lib/studio/encode";
import type { StudioSource } from "@/lib/studio/source";

import { Choices } from "./choices";
import { CropBox } from "./crop-box";
import { CutRange } from "./cut-range";
import { SaveBar } from "./save-bar";
import { StudioShell } from "./studio-shell";
import type { StudioResult } from "./studio-types";
import { useCut } from "./use-cut";
import { useFileUrl } from "./use-file-url";
import { type MakeFiles, useStudioSave } from "./use-studio-save";

/** Sides a game texture comes in. */
const SIZES = [
	{ label: "128 × 128", value: "128" },
	{ label: "256 × 256", value: "256" },
	{ label: "512 × 512", value: "512" },
] as const;
type SizeChoice = (typeof SIZES)[number]["value"];

const MOTIONS = [
	{ label: "Moving", value: "moving" },
	{ label: "One frame", value: "still" },
] as const;

const AFK = "AFK Sprite";

/** The sprite over a running Soldier, as the plugin hangs it there. */
function HeadPreview({
	kind,
	makeFile,
	settings,
}: {
	kind: "afk" | "emote";
	makeFile: (signal: AbortSignal) => Promise<File>;
	/** Changes when the picture does. */
	settings: string;
}) {
	const url = useFileUrl(settings, makeFile);
	return url ? (
		<SpritePreview kind={kind} name="your sprite" sprite={url} />
	) : (
		<div className="aspect-video w-full rounded-[12px] bg-muted" />
	);
}

/** Previews in the game's own scene; each loads when it is asked for. */
function GamePreviews({
	canvas,
	itemType,
	makeFile,
	settings,
}: {
	canvas: RefObject<HTMLCanvasElement | null>;
	itemType: string;
	makeFile: (signal: AbortSignal) => Promise<File>;
	settings: string;
}) {
	const [shown, setShown] = useState<"head" | "wall" | null>(null);
	const afk = itemType === AFK;
	const toggle = (one: "head" | "wall") =>
		setShown((now) => (now === one ? null : one));
	return (
		<div className="grid gap-3">
			<div className="flex flex-wrap items-center gap-2">
				<span className="mr-1 font-medium text-sm">See it in game</span>
				{afk ? null : (
					<Button
						aria-pressed={shown === "wall"}
						onClick={() => toggle("wall")}
						size="sm"
						type="button"
						variant={shown === "wall" ? "secondary" : "outline"}
					>
						Sprayed on a wall
					</Button>
				)}
				<Button
					aria-pressed={shown === "head"}
					onClick={() => toggle("head")}
					size="sm"
					type="button"
					variant={shown === "head" ? "secondary" : "outline"}
				>
					Over a player's head
				</Button>
			</div>
			{shown === "wall" ? (
				<figure className="grid gap-2">
					<WallScene label="Your spray on a wall" picture={canvas} />
					<figcaption className="text-muted-foreground text-xs">
						About the size of a player. The team sets the final size when it
						goes into the game.
					</figcaption>
				</figure>
			) : null}
			{shown === "head" ? (
				<HeadPreview
					kind={afk ? "afk" : "emote"}
					makeFile={makeFile}
					settings={settings}
				/>
			) : null}
		</div>
	);
}

function SpriteEditor({
	itemType,
	onDone,
	source,
}: {
	itemType: string;
	onDone: (result: StudioResult) => void;
	source: StudioSource;
}) {
	const canvas = useRef<HTMLCanvasElement>(null);
	const [crop, setCrop] = useState<Crop>(START_CROP);
	const [size, setSize] = useState<SizeChoice>("256");
	const lively = source.durationMs > 0;
	const [motion, setMotion] = useState<"moving" | "still">(
		lively ? "moving" : "still"
	);
	const control = useCut(source, SPRITE_RULES);
	const save = useStudioSave();
	const { cut, finding, limits } = control;
	const moving = motion === "moving";
	const out = { height: Number(size), width: Number(size) };

	const still = (signal: AbortSignal) =>
		makeStill({ atMs: cut.start, crop, out, signal, source });
	const make: MakeFiles = async ({ onProgress, signal }) => {
		if (!moving) {
			return [await still(signal)];
		}
		const clip = await makeClip({
			crop,
			cut,
			maxBytes: CLIP_MAX_BYTES,
			onProgress,
			out,
			signal,
			source,
		});
		return [clip, await still(signal)];
	};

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
			<div className="grid gap-4 sm:grid-cols-2">
				<Choices label="Size" onChange={setSize} options={SIZES} value={size} />
				{lively ? (
					<Choices
						label="Motion"
						onChange={(next) => {
							// One frame may sit later than a cut can start.
							control.change(clampSelection(cut, limits));
							setMotion(next);
						}}
						options={MOTIONS}
						value={motion}
					/>
				) : null}
			</div>
			{lively ? <CutRange control={control} oneFrame={!moving} /> : null}
			<p className="text-muted-foreground text-xs">
				Over a player's head, a larger size is drawn larger.
			</p>
			<GamePreviews
				canvas={canvas}
				itemType={itemType}
				makeFile={still}
				settings={JSON.stringify([crop, size, cut.start])}
			/>
			<SaveBar
				disabled={finding}
				make={make}
				note={
					moving
						? "Fills in the item's image with a still picture, and its file with the moving one."
						: "Fills in the item's image and its file."
				}
				onUrls={([file = "", image = file]) => onDone({ file, image })}
				save={save}
			/>
		</div>
	);
}

/** An emote (also the game's spray) or an AFK sprite, from the player's own
 * picture, animated picture or short video. */
export function SpriteStudio({
	itemType,
	onDone,
}: {
	itemType: string;
	onDone: (result: StudioResult) => void;
}) {
	return (
		<StudioShell
			hint="PNG, JPG, WebP or GIF up to 50 MB, or an MP4, WebM or MOV video up to 1 GB. The best 2 seconds of a video are picked for you."
			takesVideo
		>
			{(source) => (
				<SpriteEditor itemType={itemType} onDone={onDone} source={source} />
			)}
		</StudioShell>
	);
}
