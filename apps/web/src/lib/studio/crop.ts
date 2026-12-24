// Which part of a picture or video frame the Workshop studio keeps, and where
// it goes in the file it makes. Pure functions: the studio's preview and its
// export both draw by the same plan, so what you see is what is saved.

export interface Size {
	height: number;
	width: number;
}

export interface Rect extends Size {
	x: number;
	y: number;
}

export interface Crop {
	/** `fill` covers the frame and cuts the rest off; `whole` keeps everything
	 * and leaves the sides see-through. */
	fit: "fill" | "whole";
	/** Where the kept part sits in the source, 0 (left, top) to 1. */
	x: number;
	y: number;
	/** 1 keeps as much as the frame can show, more goes closer. */
	zoom: number;
}

export const MAX_ZOOM = 6;
export const START_CROP: Crop = { fit: "fill", x: 0.5, y: 0.5, zoom: 1 };

const clamp = (value: number, lo: number, hi: number): number =>
	Math.min(hi, Math.max(lo, value));

/** The part of the source that fills a frame of this shape. */
export function keptRect(source: Size, out: Size, crop: Crop): Rect {
	const aspect = out.width / out.height;
	const zoom = clamp(crop.zoom, 1, MAX_ZOOM);
	const width = Math.min(source.width, source.height * aspect) / zoom;
	const height = width / aspect;
	return {
		height,
		width,
		x: (source.width - width) * clamp(crop.x, 0, 1),
		y: (source.height - height) * clamp(crop.y, 0, 1),
	};
}

/** Where the whole source goes in the frame, centred. */
export function wholeRect(source: Size, out: Size): Rect {
	const scale = Math.min(out.width / source.width, out.height / source.height);
	const width = source.width * scale;
	const height = source.height * scale;
	return {
		height,
		width,
		x: (out.width - width) / 2,
		y: (out.height - height) / 2,
	};
}

/** What to read of the source, and where to draw it in the frame. */
export function drawPlan(
	source: Size,
	out: Size,
	crop: Crop
): { from: Rect; to: Rect } {
	if (crop.fit === "whole") {
		return { from: { ...source, x: 0, y: 0 }, to: wholeRect(source, out) };
	}
	return {
		from: keptRect(source, out, crop),
		to: { ...out, x: 0, y: 0 },
	};
}

/**
 * The picture dragged by a part of the frame (0.5 is half its width). It
 * follows the finger, so the kept part goes the other way, and it stops at
 * the edges of the source.
 */
export function panCrop(
	crop: Crop,
	source: Size,
	out: Size,
	by: { x: number; y: number }
): Crop {
	const kept = keptRect(source, out, crop);
	const roomX = source.width - kept.width;
	const roomY = source.height - kept.height;
	return {
		...crop,
		x: roomX > 0 ? clamp(crop.x - (by.x * kept.width) / roomX, 0, 1) : crop.x,
		y: roomY > 0 ? clamp(crop.y - (by.y * kept.height) / roomY, 0, 1) : crop.y,
	};
}

/** The size of a frame shaped like the source, its longer side `edge`. Even
 * numbers, so no encoder has to round. */
export function shapedLike(source: Size, edge: number): Size {
	const scale = edge / Math.max(source.width, source.height);
	const even = (value: number) => Math.max(2, Math.round(value / 2) * 2);
	return {
		height: even(source.height * scale),
		width: even(source.width * scale),
	};
}

/** A size made smaller by `scale`, never below 2 pixels and even. */
export const scaled = (size: Size, scale: number): Size => ({
	height: Math.max(2, Math.round((size.height * scale) / 2) * 2),
	width: Math.max(2, Math.round((size.width * scale) / 2) * 2),
});

/* -------------------------------- shapes -------------------------------- */

/** The shape of a clip's frame; `source` keeps the video's own. */
export type Shape = "source" | "square" | "tall" | "wide";

const SHAPE_SIZES: Readonly<Record<Exclude<Shape, "source">, Size>> = {
	square: { height: 1, width: 1 },
	tall: { height: 16, width: 9 },
	wide: { height: 9, width: 16 },
};
/** A square as long as a wide clip would hold far more pixels. */
const SQUARE_SHARE = 0.75;

/** The size of a frame of this shape, its longer side at most `edge` and
 * never longer than the source's. */
export function shapeSize(shape: Shape, source: Size, edge: number): Size {
	const longest = Math.min(edge, Math.max(source.width, source.height));
	return shape === "source"
		? shapedLike(source, longest)
		: shapedLike(
				SHAPE_SIZES[shape],
				shape === "square" ? longest * SQUARE_SHARE : longest
			);
}
