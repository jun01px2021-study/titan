/**
 * Pieces shared by the four share cards: the heading clamp, text styles and
 * the panel backdrop (a picture cut in sharp, or the blue slab).
 */
import { BlueSlab, PAD, PanelPicture } from "./frame";
import type { TextStep } from "./layout";
import { clampText } from "./text";
import { COLORS, FONT } from "./theme";

export type Drawable = (text: string) => string;

/** Pictures of a card panel: the backdrop and what sits on it. */
export interface PanelPictures {
	/** The panel fill (a blurred avatar or a cover), null for the blue slab. */
	backdrop: string | null;
	/** The avatar or art on the backdrop, null when there is none. */
	front: string | null;
}

/** Longest text a card lays out before its line clamp (keeps layout cheap). */
const MAX_TEXT = 160;

export const display = (size: number, lineHeight: number) =>
	({
		fontFamily: FONT.display,
		fontSize: size,
		fontWeight: 800,
		lineHeight,
	}) as const;

/** A name or title in Mona Sans at its size step, clamped to its lines. */
export function Heading({
	color = COLORS.foreground,
	lineHeight,
	step,
	text,
	width,
}: {
	color?: string;
	lineHeight: number;
	step: TextStep;
	text: string;
	width: number;
}) {
	return (
		<div
			style={{
				...display(step.size, lineHeight),
				color,
				display: "block",
				lineClamp: step.lines,
				overflow: "hidden",
				width,
				wordBreak: "break-word",
			}}
		>
			{clampText(text, MAX_TEXT)}
		</div>
	);
}

export const muted = (size: number) =>
	({
		color: COLORS.mutedForeground,
		display: "flex",
		fontSize: size,
		fontWeight: 500,
	}) as const;

/** One line of text, cut with an ellipsis when it is wider than its box. */
export const oneLine = {
	display: "block",
	overflow: "hidden",
	textOverflow: "ellipsis",
	whiteSpace: "nowrap",
} as const;

export const shadow = "0 18px 50px rgba(0, 0, 0, 0.5)";

export const body = (top: number, width: number) =>
	({
		display: "flex",
		flexDirection: "column",
		left: PAD,
		position: "absolute",
		top,
		width,
	}) as const;

/** A panel picture, or the blue slab when there is none. */
export function Backdrop({
	src,
	width,
}: {
	src: string | null;
	width: number;
}) {
	return src ? (
		<PanelPicture src={src} width={width} />
	) : (
		<BlueSlab width={width} />
	);
}
