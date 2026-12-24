"use client";

import {
	idOfPiece,
	type NameplatePiece,
	PIECE_LIMITS,
	PIECE_PICTURE_MIN_WIDTH,
	PLATE_BORDERS,
	PLATE_PATTERNS,
	type PlateBorderStyle,
} from "@hype/contracts/flair-piece";
import {
	PLATE_BORDER_NAMES,
	PLATE_PATTERN_NAMES,
} from "@hype/contracts/flair-piece-options";
import {
	freshEffect,
	THEME_EFFECT_GROUPS,
	THEME_EFFECTS,
	type ThemeEffectGroup,
} from "@hype/contracts/theme-effects";
import {
	THEME_ZOOM_MAX,
	type ThemeCrop,
	type ThemeScene,
} from "@hype/contracts/theme-look";
import { useState } from "react";

import { PieceArt } from "@/components/flair/piece-art";
import { ColorRow } from "@/components/theme-designer/color-row";
import { zoomCrop } from "@/components/theme-designer/design-model";
import { GroupToggle } from "@/components/theme-designer/group-toggle";
import {
	EffectSettings,
	EffectTile,
} from "@/components/theme-designer/motion-tab";
import { OwnPicture } from "@/components/theme-designer/own-picture";
import { PickTile } from "@/components/theme-designer/pick-tile";
import {
	CropFrame,
	usePictureSize,
} from "@/components/theme-designer/picture-crop";
import { SliderRow } from "@/components/theme-designer/slider-row";

import { type DesignPatch, withPiece } from "./designer-state";
import { MotionTiles } from "./motion-tiles";
import { choicesOf, Part, PieceColours, RemovePicture } from "./piece-parts";
import { pictureSrc, rememberPicked } from "./piece-pictures";

const WHOLE = { x: 50, y: 50, zoom: 1 };
/** Where a border starts: thin and light, so it shows on every colour. */
const FRESH_BORDER = { colour: "#ffffff", width: 1 };
const BORDERS: { id: PlateBorderStyle | "none"; name: string }[] = [
	{ id: "none", name: "None" },
	...choicesOf(PLATE_BORDERS, PLATE_BORDER_NAMES),
];

/** The plate behind nothing, small, for a tile. */
const Plate = ({ piece }: { piece: NameplatePiece }) => (
	<span className="absolute inset-2 isolate rounded-lg">
		<PieceArt id={idOfPiece(piece, false)} piece={piece} />
	</span>
);

/** The part of the player's own picture that shows behind the name. */
function PlateCrop({
	onPicture,
	picture,
}: {
	onPicture: (picture: NameplatePiece["picture"]) => void;
	picture: NonNullable<NameplatePiece["picture"]>;
}) {
	const url = pictureSrc(picture.upload);
	const size = usePictureSize(url);
	const put = ({ x, y, zoom }: ThemeCrop) =>
		onPicture({ ...picture, x: Math.round(x), y: Math.round(y), zoom });
	return (
		<div className="space-y-3">
			<CropFrame
				active
				crop={picture}
				label="Nameplate"
				onChange={put}
				onTouch={() => undefined}
				shape="aspect-[5/1]"
				size={size}
				url={url}
			/>
			<SliderRow
				label="Zoom"
				max={THEME_ZOOM_MAX * 100}
				min={100}
				onValue={(zoom) => put(zoomCrop(picture, zoom / 100))}
				shown={`${Math.round(picture.zoom * 100)}%`}
				step={5}
				value={Math.round(picture.zoom * 100)}
			/>
			<RemovePicture onRemove={() => onPicture(null)} />
		</div>
	);
}

/** The four light effects that need no canvas. */
const CLASSIC = "classic";
type EffectGroup = ThemeEffectGroup | typeof CLASSIC;
const EFFECT_GROUPS: readonly { id: EffectGroup; name: string }[] = [
	...THEME_EFFECT_GROUPS,
	{ id: CLASSIC, name: "Classic" },
];

/** The plate's colours as a scene, for the effects drawn over them. */
function sceneOf({ angle, colours }: NameplatePiece): ThemeScene {
	const [from = "#000000", ...rest] = colours;
	const to = rest.at(-1) ?? from;
	const blend = { from, mid: rest.slice(0, -1), to };
	return { angle, day: blend, kind: "blend", night: blend };
}

/** What moves over the plate: one effect, from the theme designer's list. */
function PlateEffects({
	onMotion,
	piece,
}: {
	onMotion: (motion: NameplatePiece["motion"]) => void;
	piece: NameplatePiece;
}) {
	const { motion } = piece;
	const worn = typeof motion === "string" ? undefined : motion;
	const wornItem = THEME_EFFECTS.find(({ id }) => id === worn?.id);
	const [group, setGroup] = useState<EffectGroup>(
		() => wornItem?.group ?? CLASSIC
	);
	const scene = sceneOf(piece);
	const plain = { ...piece, border: null, picture: null };
	return (
		<>
			<GroupToggle
				groups={EFFECT_GROUPS}
				label="Kind of effect"
				onGroup={setGroup}
				value={group}
			/>
			<div className="grid grid-cols-3 gap-2">
				{group === CLASSIC ? (
					<MotionTiles
						className="aspect-[2/1]"
						draw={(one) => <Plate piece={{ ...plain, motion: one }} />}
						onPick={onMotion}
						value={typeof motion === "string" ? motion : null}
					/>
				) : (
					THEME_EFFECTS.filter((item) => item.group === group).map((item) => (
						<EffectTile
							dark={false}
							item={item}
							key={item.id}
							onPick={() =>
								onMotion(item.id === worn?.id ? "none" : freshEffect(item))
							}
							scene={scene}
							worn={item.id === worn?.id ? worn : undefined}
						/>
					))
				)}
			</div>
			{worn && wornItem ? (
				<EffectSettings
					effect={worn}
					item={wornItem}
					onEffect={onMotion}
					onRemove={() => onMotion("none")}
				/>
			) : null}
		</>
	);
}

/** A nameplate (#1630): colours or a picture, a pattern, a border, an effect. */
export function NameplateEditor({
	piece,
	update,
}: {
	piece: NameplatePiece;
	update: (patch: DesignPatch) => void;
}) {
	const set = (change: Partial<NameplatePiece>) =>
		update(withPiece({ ...piece, ...change }));
	const { angle, border, colours, pattern, picture } = piece;
	const plain = {
		...piece,
		border: null,
		motion: "none",
		picture: null,
	} as const;
	return (
		<>
			<Part title="Colours">
				<PieceColours
					colours={colours}
					id="nameplate-colour"
					onColours={(next) => set({ colours: next })}
				/>
				{colours.length > 1 ? (
					<SliderRow
						label="Direction"
						max={PIECE_LIMITS.angle[1]}
						min={PIECE_LIMITS.angle[0]}
						onValue={(next) => set({ angle: next })}
						shown={`${angle}°`}
						value={angle}
					/>
				) : null}
			</Part>
			<Part title="Your own picture">
				<OwnPicture
					has={picture !== null}
					minWidth={PIECE_PICTURE_MIN_WIDTH.nameplate}
					note="It lies over the colours."
					onPick={() => (media, file) => {
						rememberPicked(media.id, file);
						// The plate may have changed while the picture was sent.
						update((old) =>
							withPiece({
								...old.pieces.nameplate,
								picture: { ...WHOLE, upload: media.id },
							})(old)
						);
					}}
				/>
				{picture ? (
					<PlateCrop
						onPicture={(next) => set({ picture: next })}
						picture={picture}
					/>
				) : null}
			</Part>
			<Part title="Pattern">
				<div className="grid grid-cols-3 gap-2">
					{PLATE_PATTERNS.map((one) => (
						<PickTile
							className="aspect-[2/1]"
							key={one}
							label={PLATE_PATTERN_NAMES[one]}
							onPick={() => set({ pattern: one })}
							selected={one === pattern}
						>
							<Plate piece={{ ...plain, pattern: one }} />
						</PickTile>
					))}
				</div>
			</Part>
			<Part title="Border">
				<GroupToggle
					groups={BORDERS}
					label="Kind of border"
					onGroup={(style) =>
						set({
							border:
								style === "none" ? null : { ...FRESH_BORDER, ...border, style },
						})
					}
					value={border?.style ?? "none"}
				/>
				{border ? (
					<div className="space-y-1">
						<ColorRow
							id="nameplate-border"
							label="Colour of the border"
							onColor={(hex) =>
								set({ border: { ...border, colour: hex.toLowerCase() } })
							}
							value={border.colour}
						/>
						<SliderRow
							label="Thickness"
							max={PIECE_LIMITS.border[1]}
							min={PIECE_LIMITS.border[0]}
							onValue={(width) => set({ border: { ...border, width } })}
							shown={String(border.width)}
							value={border.width}
						/>
					</div>
				) : null}
			</Part>
			<Part title="Effect">
				<PlateEffects onMotion={(motion) => set({ motion })} piece={piece} />
			</Part>
		</>
	);
}
