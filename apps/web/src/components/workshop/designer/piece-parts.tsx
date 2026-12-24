"use client";

import { PIECE_COLOURS_MAX } from "@hype/contracts/flair-piece";
import { PIECE_PRESETS } from "@hype/contracts/flair-piece-options";
import { Button } from "@hype/ui/components/button";
import { PlusIcon, Trash2Icon } from "lucide-react";
import type { ReactNode } from "react";

import { blend } from "@/components/flair/piece-model";
import { ColorRow } from "@/components/theme-designer/color-row";
import { PickTile } from "@/components/theme-designer/pick-tile";
import { SliderRow } from "@/components/theme-designer/slider-row";

/*
 * What the editors of a nameplate, a frame and a name style (#1630) share.
 * The tiles, sliders and colour rows are the theme designer's own.
 */

/** One thing to choose, with its name over it. */
export const Part = ({
	children,
	title,
}: {
	children: ReactNode;
	title: string;
}) => (
	<section className="space-y-3">
		<h3 className="font-medium text-sm">{title}</h3>
		{children}
	</section>
);

/** A record of names as the choices of a GroupToggle, in the list's order. */
export const choicesOf = <Id extends string>(
	ids: readonly Id[],
	names: Readonly<Record<Id, string>>
): { id: Id; name: string }[] => ids.map((id) => ({ id, name: names[id] }));

const GLOW = ["None", "Soft", "Medium", "Strong"];

/** How far the light around a frame or a name reaches. */
export const GlowSlider = ({
	onGlow,
	value,
}: {
	onGlow: (glow: number) => void;
	value: number;
}) => (
	<SliderRow
		label="Glow"
		max={GLOW.length - 1}
		min={0}
		onValue={onGlow}
		shown={GLOW[value] ?? ""}
		value={value}
	/>
);

/** Takes the player's own picture off again. */
export const RemovePicture = ({ onRemove }: { onRemove: () => void }) => (
	<Button
		className="h-11 w-full lg:h-10"
		onClick={onRemove}
		type="button"
		variant="ghost"
	>
		<Trash2Icon aria-hidden="true" />
		Remove the picture
	</Button>
);

/** One to five colours: ready sets, and each colour by itself. */
export function PieceColours({
	colours,
	id,
	onColours,
}: {
	colours: readonly string[];
	/** Start of the element ids. */
	id: string;
	onColours: (colours: string[]) => void;
}) {
	const last = colours.at(-1) ?? "#ffffff";
	return (
		<div className="space-y-3">
			<div className="grid grid-cols-3 gap-2">
				{PIECE_PRESETS.map((preset) => (
					<PickTile
						className="aspect-[5/2]"
						key={preset.name}
						label={preset.name}
						onPick={() => onColours([...preset.colours])}
						selected={preset.colours.join() === colours.join()}
					>
						<span
							className="absolute inset-0"
							style={{ backgroundImage: blend(90, preset.colours) }}
						/>
					</PickTile>
				))}
			</div>
			<div>
				{colours.map((colour, at) => (
					<ColorRow
						id={`${id}-${at}`}
						// biome-ignore lint/suspicious/noArrayIndexKey: a colour is known by its place in the blend
						key={at}
						label={`Colour ${at + 1}`}
						onClear={
							colours.length > 1
								? () => onColours(colours.filter((_, i) => i !== at))
								: undefined
						}
						onColor={(hex) =>
							onColours(
								colours.map((old, i) => (i === at ? hex.toLowerCase() : old))
							)
						}
						value={colour}
					/>
				))}
			</div>
			{colours.length < PIECE_COLOURS_MAX ? (
				<Button
					className="h-11 w-full lg:h-10"
					onClick={() => onColours([...colours, last])}
					type="button"
					variant="outline"
				>
					<PlusIcon aria-hidden="true" />
					Add a colour
				</Button>
			) : null}
		</div>
	);
}
