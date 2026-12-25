"use client";

import { Label } from "@hype/ui/components/label";
import { Switch } from "@hype/ui/components/switch";
import { parseHex } from "@hype/ui/lib/color";
import { useId, useRef, useState } from "react";

import { SpritePreview } from "@/components/items/preview/sprite-preview";
import { ColorField } from "@/components/workshop/designer/color-field";
import { SliderRow } from "@/components/workshop/designer/cut-controls";
import type { Selection } from "@/lib/audio/selection";
import { type Crop, START_CROP } from "@/lib/studio/crop";
import type { StudioSource } from "@/lib/studio/source";
import {
	makeTrail,
	type TrailLookOptions,
	trailTileSize,
} from "@/lib/studio/trail-file";
import { PATTERNS, patternUnits } from "@/lib/studio/trail-texture";

import { Choices } from "./choices";
import { CropBox } from "./crop-box";
import { SaveBar } from "./save-bar";
import { StudioShell } from "./studio-shell";
import type { StudioResult } from "./studio-types";
import { useFileUrl } from "./use-file-url";
import { useStudioSave } from "./use-studio-save";

const LENGTHS = PATTERNS.map((copies) => ({
	label: `${patternUnits(copies)} units`,
	value: String(copies),
}));
const FIRST_FRAME: Selection = { length: 0, start: 0 };

function TrailEditor({
	onDone,
	source,
}: {
	onDone: (result: StudioResult) => void;
	source: StudioSource;
}) {
	const canvas = useRef<HTMLCanvasElement>(null);
	const smoothId = useId();
	const [crop, setCrop] = useState<Crop>(START_CROP);
	const [copies, setCopies] = useState<TrailLookOptions["copies"]>(1);
	const [smooth, setSmooth] = useState(true);
	const [color, setColor] = useState("ffffff");
	const [strength, setStrength] = useState(0);
	const [soft, setSoft] = useState(40);
	const save = useStudioSave();

	const rgb = parseHex(color);
	const look: TrailLookOptions = {
		copies,
		smooth,
		soft: soft / 100,
		tint: rgb ? [rgb.r, rgb.g, rgb.b] : [255, 255, 255],
		tintStrength: strength / 100,
	};
	const make = (signal: AbortSignal) =>
		makeTrail({ crop, look, signal, source });
	const url = useFileUrl(JSON.stringify([crop, look]), make);

	return (
		<div className="grid gap-5">
			{source.kind === "moving" ? (
				<p className="text-muted-foreground text-xs">
					A trail is one still picture in the game, so the first frame is used.
				</p>
			) : null}
			{url ? (
				<SpritePreview kind="trail" name="your trail" sprite={url} />
			) : (
				<div className="aspect-video w-full rounded-[12px] bg-muted" />
			)}
			<CropBox
				canvas={canvas}
				crop={crop}
				cut={FIRST_FRAME}
				moving={false}
				onCrop={setCrop}
				out={trailTileSize(copies, smooth)}
				source={source}
			/>
			<p className="text-muted-foreground text-xs">
				Up and down in the frame is along the trail. Black does not show: the
				trail glows over the map.
			</p>
			<div className="grid items-start gap-5 sm:grid-cols-2">
				<div className="grid gap-4">
					<ColorField
						label="Tint"
						onChange={(hex) => {
							setColor(hex);
							// Picking a colour should show at once.
							setStrength((now) => now || 100);
						}}
						value={color}
						warn={false}
					/>
					<SliderRow
						label="Tint strength"
						max={100}
						onChange={setStrength}
						step={5}
						unit="%"
						value={strength}
					/>
				</div>
				<div className="grid gap-4">
					<Choices
						label="Pattern length"
						onChange={(next) =>
							setCopies(PATTERNS.find((one) => String(one) === next) ?? 1)
						}
						options={LENGTHS}
						value={String(copies)}
					/>
					<SliderRow
						label="Soft sides"
						max={100}
						onChange={setSoft}
						step={5}
						unit="%"
						value={soft}
					/>
					<div className="flex items-center justify-between gap-3">
						<Label htmlFor={smoothId}>Join the pattern without a seam</Label>
						<Switch
							checked={smooth}
							id={smoothId}
							onCheckedChange={setSmooth}
						/>
					</div>
				</div>
			</div>
			<p className="text-muted-foreground text-xs">
				The pattern repeats after its length. How long the trail itself is comes
				from the game: each part of it fades in 1 second.
			</p>
			<SaveBar
				designer
				make={async ({ signal }) => [await make(signal)]}
				note="It becomes the picture of your item, and the trail in the game is made from it."
				onUrls={([image = ""]) => onDone({ file: image, image })}
				save={save}
			/>
		</div>
	);
}

/** A trail's texture from the player's own picture, for the Item Designer. */
export function TrailStudio({
	onDone,
}: {
	onDone: (result: StudioResult) => void;
}) {
	return (
		<StudioShell
			hint="PNG, JPG, WebP or GIF up to 50 MB. A bright picture on a dark or see-through background works best."
			takesVideo={false}
		>
			{(source) => <TrailEditor onDone={onDone} source={source} />}
		</StudioShell>
	);
}
