"use client";

import { NAME_MOVES, type NamePiece } from "@hype/contracts/flair-piece";
import {
	NAME_MOVE_NAMES,
	nameColours,
} from "@hype/contracts/flair-piece-options";

import { ColorRow } from "@/components/theme-designer/color-row";
import { FontPicker } from "@/components/theme-designer/font-picker";
import { GroupToggle } from "@/components/theme-designer/group-toggle";

import { type DesignPatch, withPiece } from "./designer-state";
import { choicesOf, GlowSlider, Part, PieceColours } from "./piece-parts";

const MOVES = choicesOf(NAME_MOVES, NAME_MOVE_NAMES);
const OUTLINES = [
	{ id: "0", name: "None" },
	{ id: "1", name: "Thin" },
	{ id: "2", name: "Thick" },
] as const;
const FRESH_OUTLINE = "#101318";

/** A name style (#1630): the font, its colours, an outline, a glow, a movement. */
export function NameStyleEditor({
	ink,
	name,
	piece,
	update,
}: {
	/** The colours as they were picked. */
	ink: readonly string[];
	/** The player's name, written in every font. */
	name: string;
	piece: NamePiece;
	update: (patch: DesignPatch) => void;
}) {
	const { font: id, glow, move, outline, spacing, weight } = piece;
	const set = (change: Partial<NamePiece>) =>
		update(withPiece({ ...piece, ...change }));
	return (
		<>
			<Part title="Font">
				<FontPicker
					// A name has the size of the place it is written in.
					font={{ id, size: 100, spacing, weight }}
					onFont={(font) =>
						set({ font: font.id, spacing: font.spacing, weight: font.weight })
					}
					part="head"
					sizes={false}
					words={name}
				/>
			</Part>
			<Part title="Colours">
				<PieceColours
					colours={ink}
					id="name-colour"
					onColours={(nameInk) =>
						update((old) => ({
							...withPiece(nameColours(piece, nameInk))(old),
							nameInk,
						}))
					}
				/>
				<p className="text-muted-foreground text-xs">
					On a light or a dark page a colour is made darker or lighter where it
					has to be, so your name can always be read.
				</p>
			</Part>
			<Part title="Outline">
				<GroupToggle
					groups={OUTLINES}
					label="Outline"
					onGroup={(next) =>
						set({
							outline:
								next === "0"
									? null
									: {
											colour: outline?.colour ?? FRESH_OUTLINE,
											width: Number(next),
										},
						})
					}
					value={OUTLINES[outline?.width ?? 0]?.id ?? "0"}
				/>
				{outline ? (
					<ColorRow
						id="name-outline"
						label="Colour of the outline"
						onColor={(hex) =>
							set({ outline: { ...outline, colour: hex.toLowerCase() } })
						}
						value={outline.colour}
					/>
				) : null}
			</Part>
			<Part title="Glow and movement">
				<GlowSlider onGlow={(next) => set({ glow: next })} value={glow} />
				<GroupToggle
					groups={MOVES}
					label="Movement"
					onGroup={(next) => set({ move: next })}
					value={move}
				/>
			</Part>
		</>
	);
}
