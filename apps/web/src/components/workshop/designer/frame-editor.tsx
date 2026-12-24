"use client";

import {
	FRAME_MOVES,
	FRAME_SHAPES,
	type FramePiece,
	idOfPiece,
	PIECE_LIMITS,
	PIECE_PICTURE_MIN_WIDTH,
} from "@hype/contracts/flair-piece";
import {
	FRAME_MOVE_NAMES,
	FRAME_SHAPE_NAMES,
} from "@hype/contracts/flair-piece-options";

import { PieceArt } from "@/components/flair/piece-art";
import { ColorRow } from "@/components/theme-designer/color-row";
import { GroupToggle } from "@/components/theme-designer/group-toggle";
import { OwnPicture } from "@/components/theme-designer/own-picture";
import { PickTile } from "@/components/theme-designer/pick-tile";
import { SliderRow } from "@/components/theme-designer/slider-row";

import { type DesignPatch, withPiece } from "./designer-state";
import {
	choicesOf,
	GlowSlider,
	Part,
	PieceColours,
	RemovePicture,
} from "./piece-parts";
import { rememberPicked } from "./piece-pictures";

const MOVES = choicesOf(FRAME_MOVES, FRAME_MOVE_NAMES);
/** A picture starts a little larger than the avatar, like a drawn frame. */
const FRESH_SIZE = 120;

/** The frame around an empty avatar, for a tile. */
const Frame = ({ piece }: { piece: FramePiece }) => (
	<span className="absolute inset-0 grid place-items-center">
		<span className="relative block size-9 rounded-full bg-muted-foreground/30">
			<PieceArt id={idOfPiece(piece, false)} piece={piece} />
		</span>
	</span>
);

/** What a drawn frame looks like: its shape, its colours, its thickness. */
function DrawnFrame({
	piece,
	set,
}: {
	piece: FramePiece;
	set: (change: Partial<FramePiece>) => void;
}) {
	return (
		<>
			<Part title="Shape">
				<div className="grid grid-cols-4 gap-2">
					{FRAME_SHAPES.map((shape) => (
						<PickTile
							className="aspect-square"
							key={shape}
							label={FRAME_SHAPE_NAMES[shape]}
							onPick={() => set({ shape })}
							selected={shape === piece.shape}
						>
							<Frame piece={{ ...piece, move: "none", shape }} />
						</PickTile>
					))}
				</div>
				<SliderRow
					label="Thickness"
					max={PIECE_LIMITS.frameWidth[1]}
					min={PIECE_LIMITS.frameWidth[0]}
					onValue={(width) => set({ width })}
					shown={String(piece.width)}
					value={piece.width}
				/>
			</Part>
			<Part title="Colours">
				<PieceColours
					colours={piece.colours}
					id="frame-colour"
					onColours={(colours) => set({ colours })}
				/>
			</Part>
		</>
	);
}

/** An avatar frame (#1630): a drawn shape or a picture, a glow, a movement. */
export function FrameEditor({
	piece,
	update,
}: {
	piece: FramePiece;
	update: (patch: DesignPatch) => void;
}) {
	const set = (change: Partial<FramePiece>) =>
		update(withPiece({ ...piece, ...change }));
	const { colours, glow, move, picture } = piece;
	return (
		<>
			{picture ? null : <DrawnFrame piece={piece} set={set} />}
			<Part title="Your own picture">
				<OwnPicture
					has={picture !== null}
					minWidth={PIECE_PICTURE_MIN_WIDTH.frame}
					note="Use a square picture with a see-through middle. It takes the place of the shape."
					onPick={() => (media, file) => {
						rememberPicked(media.id, file);
						// The frame may have changed while the picture was sent.
						update((old) =>
							withPiece({
								...old.pieces.frame,
								picture: {
									size: old.pieces.frame.picture?.size ?? FRESH_SIZE,
									upload: media.id,
								},
							})(old)
						);
					}}
				/>
				{picture ? (
					<>
						<SliderRow
							label="Size"
							max={PIECE_LIMITS.pictureSize[1]}
							min={PIECE_LIMITS.pictureSize[0]}
							onValue={(size) => set({ picture: { ...picture, size } })}
							shown={`${picture.size}%`}
							value={picture.size}
						/>
						<RemovePicture onRemove={() => set({ picture: null })} />
					</>
				) : null}
			</Part>
			<Part title="Glow and movement">
				<GlowSlider onGlow={(next) => set({ glow: next })} value={glow} />
				{picture && glow > 0 ? (
					<ColorRow
						id="frame-glow"
						label="Colour of the glow"
						onColor={(hex) =>
							set({ colours: [hex.toLowerCase(), ...colours.slice(1)] })
						}
						value={colours[0] ?? "#ffffff"}
					/>
				) : null}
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
