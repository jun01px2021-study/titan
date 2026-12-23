// What the site engraves on a guild trophy (titan#1689): the guild's emblem,
// its name and the week, cut into the plinth's plate, and the emblem on the
// Rival Cup's medallion. Plain 2D canvas painting, no three.js here.
import type { DecalFont } from "./badge-paint";
import type { TrophyPlaque } from "./trophy-kit";

/** Pixels per world unit on the plate's canvas. */
const PLATE_PX = 480;
/** Long names shrink to this share of the full size, then end in "…". */
const MIN_SHRINK = 0.5;

/** `text` cut to fit `width` at the context's font. */
function clipped(ctx: CanvasRenderingContext2D, text: string, width: number) {
	if (ctx.measureText(text).width <= width) {
		return text;
	}
	const letters = [...text];
	while (
		letters.length > 1 &&
		ctx.measureText(`${letters.join("")}…`).width > width
	) {
		letters.pop();
	}
	return `${letters.join("").trimEnd()}…`;
}

/** One engraved line: dark in the cut, light along its lower edge. */
function engrave(
	ctx: CanvasRenderingContext2D,
	draw: (dy: number) => void,
	ink: string,
	depth: number
) {
	ctx.fillStyle = "rgb(255 255 255 / 0.55)";
	draw(depth);
	ctx.fillStyle = ink;
	draw(0);
}

/** The emblem in one flat colour, `side` px square. */
function inked(emblem: CanvasImageSource, side: number, ink: string) {
	const canvas = document.createElement("canvas");
	canvas.width = side;
	canvas.height = side;
	const ctx = canvas.getContext("2d");
	if (!ctx) {
		return null;
	}
	ctx.drawImage(emblem, 0, 0, side, side);
	ctx.globalCompositeOperation = "source-in";
	ctx.fillStyle = ink;
	ctx.fillRect(0, 0, side, side);
	return canvas;
}

/** The plate's engraving: the emblem, then the name over the week. */
export function paintPlaque(
	{ emblem, name, when }: TrophyPlaque,
	{ h, ink, w }: { h: number; ink: string; w: number },
	font: DecalFont
): HTMLCanvasElement | null {
	const canvas = document.createElement("canvas");
	canvas.width = Math.round(w * PLATE_PX);
	canvas.height = Math.round(h * PLATE_PX);
	const ctx = canvas.getContext("2d");
	if (!ctx) {
		return null;
	}
	const [cw, ch] = [canvas.width, canvas.height];
	const pad = ch * 0.16;
	const depth = Math.max(1, ch * 0.012);
	const side = Math.round(ch - pad * 1.5);
	const mark = emblem ? inked(emblem, side, ink) : null;
	const glow = emblem ? inked(emblem, side, "rgb(255 255 255 / 0.55)") : null;
	const left = mark ? pad + side + pad * 0.8 : pad;
	const room = cw - left - pad;
	const setSize = (px: number) => {
		ctx.font = `800 ${px}px ${font.family}`;
		if ("fontStretch" in ctx) {
			ctx.fontStretch = "expanded";
		}
	};
	ctx.textBaseline = "middle";
	const full = ch * 0.36;
	setSize(full);
	const shrink = Math.min(1, room / ctx.measureText(name).width);
	const size = full * Math.max(MIN_SHRINK, shrink);
	setSize(size);
	const title = clipped(ctx, name, room);
	const titleWidth = ctx.measureText(title).width;
	const small = ch * 0.25;
	setSize(small);
	const whenWidth = Math.min(room, ctx.measureText(when).width);
	// The emblem and the words sit in the middle of the plate together.
	const shift = Math.max(0, (room - Math.max(titleWidth, whenWidth)) / 2);
	if (mark && glow) {
		ctx.drawImage(glow, pad + shift, (ch - side) / 2 + depth);
		ctx.drawImage(mark, pad + shift, (ch - side) / 2);
	}
	const line = (text: string, y: number, px: number) => {
		setSize(px);
		engrave(
			ctx,
			(dy) => ctx.fillText(text, left + shift, y + dy, room),
			ink,
			depth
		);
	};
	line(title, ch * 0.35, size);
	line(when, ch * 0.72, small);
	return canvas;
}

/** The emblem in light metal, for the Rival Cup's enamel. */
export const paintEmblem = (emblem: CanvasImageSource) =>
	inked(emblem, 256, "oklch(0.97 0.03 95)");
