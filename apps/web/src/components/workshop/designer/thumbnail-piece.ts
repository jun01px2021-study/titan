/**
 * What the card picture (./thumbnail-draw) draws of a nameplate, an avatar
 * frame or a name style (#1630): the look itself, as the website shows it
 * (packages/site/src/components/flair/piece-art.tsx), but still.
 */
import {
	type FramePiece,
	type NamePiece,
	type NameplatePiece,
	type PlatePattern,
	pieceOfId,
} from "@hype/contracts/flair-piece";
import { SITE_FONT, themeFontFamily } from "@hype/contracts/theme-lettering";

import { LAUREL_ANGLES } from "@/components/flair/laurel";
import {
	CENTER,
	type FrameLine,
	frameLines,
	glowOf,
	laurelLeaf,
} from "@/components/flair/piece-model";

type Ctx = CanvasRenderingContext2D;

interface Box {
	h: number;
	w: number;
	x: number;
	y: number;
}

const SAMPLE_NAME = "Player";
const TURN = Math.PI * 2;
const RAD = Math.PI / 180;

/** The two ends of a CSS blend at `angle` degrees across a box. */
export function blendEnds(angle: number, { h, w, x, y }: Box) {
	const sin = Math.sin(angle * RAD);
	const cos = Math.cos(angle * RAD);
	const half = (Math.abs(w * sin) + Math.abs(h * cos)) / 2;
	const mid = { x: x + w / 2, y: y + h / 2 };
	return {
		from: { x: mid.x - sin * half, y: mid.y + cos * half },
		to: { x: mid.x + sin * half, y: mid.y - cos * half },
	};
}

/** Where a picture lies that covers `box`, moved and zoomed as it was cut. */
export function coverBox(
	picture: { height: number; width: number },
	crop: { x: number; y: number; zoom: number },
	box: Box
): Box {
	const cover =
		Math.max(box.w / picture.width, box.h / picture.height) * crop.zoom;
	const w = picture.width * cover;
	const h = picture.height * cover;
	return {
		h,
		w,
		x: box.x + ((box.w - w) * crop.x) / 100,
		y: box.y + ((box.h - h) * crop.y) / 100,
	};
}

function paintOf(
	ctx: Ctx,
	{ from, to }: ReturnType<typeof blendEnds>,
	colours: readonly string[]
): CanvasGradient {
	const paint = ctx.createLinearGradient(from.x, from.y, to.x, to.y);
	colours.forEach((colour, i) => {
		paint.addColorStop(
			colours.length > 1 ? i / (colours.length - 1) : 0,
			colour
		);
	});
	return paint;
}

/** A loaded picture with its size, or null. */
const loaded = (picture: CanvasImageSource | null): HTMLImageElement | null =>
	picture instanceof HTMLImageElement && picture.naturalWidth > 0
		? picture
		: null;

/* --------------------------------- frames --------------------------------- */

/** The frame's box of 132 is drawn this much larger, from this corner. */
const FRAME = { scale: 1.75, y: 26 };
const AVATAR = 49.5;

/** The avatar the frame goes around: a head and shoulders. */
function drawAvatar(ctx: Ctx) {
	ctx.save();
	ctx.beginPath();
	ctx.arc(CENTER, CENTER, AVATAR, 0, TURN);
	ctx.fillStyle = "#3a404c";
	ctx.fill();
	ctx.clip();
	ctx.fillStyle = "#8b93a3";
	ctx.beginPath();
	ctx.arc(CENTER, 56, 16, 0, TURN);
	ctx.fill();
	ctx.beginPath();
	ctx.ellipse(CENTER, 106, 32, 27, 0, 0, TURN);
	ctx.fill();
	ctx.restore();
}

function drawLine(ctx: Ctx, line: FrameLine, grow: number) {
	const r = line.r ?? 0;
	const unit = line.parts ? (TURN * r) / line.parts : 0;
	ctx.lineWidth = line.width + grow;
	ctx.lineCap = line.round ? "round" : "butt";
	ctx.setLineDash(
		(line.dash ?? "")
			.split(" ")
			.filter(Boolean)
			.map((part) => Number(part) * unit)
	);
	ctx.beginPath();
	if (line.points) {
		for (const point of line.points.split(" ")) {
			const [x = 0, y = 0] = point.split(",").map(Number);
			ctx.lineTo(x, y);
		}
		ctx.closePath();
	} else {
		ctx.arc(CENTER, CENTER, r, 0, TURN);
	}
	ctx.stroke();
	ctx.setLineDash([]);
}

function drawLaurel(ctx: Ctx, width: number, grow: number) {
	const { leaf, thick } = laurelLeaf(width);
	for (const angle of LAUREL_ANGLES) {
		for (const side of [1, -1]) {
			ctx.save();
			ctx.translate(CENTER, CENTER);
			ctx.rotate(side * angle * RAD);
			ctx.translate(0, 56);
			ctx.rotate(side * -24 * RAD);
			ctx.beginPath();
			ctx.ellipse(0, 0, leaf + grow / 2, thick + grow / 2, 0, 0, TURN);
			ctx.restore();
			ctx.fill();
		}
	}
	ctx.beginPath();
	ctx.arc(CENTER, 123, thick + grow / 2, 0, TURN);
	ctx.fill();
}

function drawFrame(
	ctx: Ctx,
	piece: FramePiece,
	mid: number,
	picture: HTMLImageElement | null
) {
	ctx.save();
	ctx.translate(mid - CENTER * FRAME.scale, FRAME.y);
	ctx.scale(FRAME.scale, FRAME.scale);
	drawAvatar(ctx);
	if (piece.picture && picture) {
		const { size } = piece.picture;
		const fit = size / Math.max(picture.naturalWidth, picture.naturalHeight);
		const w = picture.naturalWidth * fit;
		const h = picture.naturalHeight * fit;
		if (piece.glow > 0) {
			ctx.shadowColor = piece.colours[0] ?? "#ffffff";
			ctx.shadowBlur = piece.glow * 4 * FRAME.scale;
		}
		ctx.drawImage(picture, CENTER - w / 2, CENTER - h / 2, w, h);
		ctx.restore();
		return;
	}
	const ends = { from: { x: 22, y: 22 }, to: { x: 110, y: 110 } };
	const paint = paintOf(ctx, ends, piece.colours);
	ctx.strokeStyle = paint;
	ctx.fillStyle = paint;
	ctx.lineJoin = "round";
	for (const { grow, opacity } of [
		...glowOf(piece.glow),
		{ grow: 0, opacity: 1 },
	]) {
		ctx.globalAlpha = opacity;
		if (piece.shape === "laurel") {
			drawLaurel(ctx, piece.width, grow);
		}
		for (const line of frameLines(piece)) {
			drawLine(ctx, line, grow);
		}
	}
	ctx.restore();
}

/* ------------------------------- nameplates ------------------------------- */

const PLATE = { h: 96, w: 328, y: 96 };
/** The website shows what lies behind a name this strong (flair-piece.css). */
const PLATE_STRENGTH = 0.36;
const PAGE = "#0e1116";
const CELL = 26;

/** Every start of a cell along `length`, one before it included. */
const steps = (from: number, length: number, size = CELL): number[] =>
	Array.from(
		{ length: Math.ceil(length / size) + 2 },
		(_, i) => from + (i - 1) * size
	);

/** Rows of a line that goes up and down. */
function drawRows(
	ctx: Ctx,
	{ h, w, x, y }: Box,
	bend: (at: number, row: number) => void
) {
	for (const row of steps(y, h)) {
		ctx.beginPath();
		ctx.moveTo(x - CELL, row);
		for (const at of steps(x, w)) {
			bend(at, row);
		}
		ctx.stroke();
	}
}

/** The patterns of flair-piece.css, one drawing each. */
const PATTERNS: Record<
	Exclude<PlatePattern, "none">,
	(ctx: Ctx, box: Box) => void
> = {
	checks: (ctx, { h, w, x, y }) => {
		steps(y, h).forEach((row, i) => {
			steps(x, w).forEach((at, j) => {
				if ((i + j) % 2 === 0) {
					ctx.fillRect(at, row, CELL, CELL);
				}
			});
		});
	},
	dots: (ctx, { h, w, x, y }) => {
		for (const row of steps(y, h)) {
			for (const at of steps(x, w)) {
				ctx.beginPath();
				ctx.arc(at + CELL / 2, row + CELL / 2, 5, 0, TURN);
				ctx.fill();
			}
		}
	},
	grid: (ctx, { h, w, x, y }) => {
		for (const at of steps(x, w)) {
			ctx.fillRect(at, y, 2, h);
		}
		for (const row of steps(y, h)) {
			ctx.fillRect(x, row, w, 2);
		}
	},
	rays: (ctx, { h, w, x, y }) => {
		const mid = { x: x + w / 2, y: y + h };
		for (let i = 0; i < 18; i += 2) {
			ctx.beginPath();
			ctx.moveTo(mid.x, mid.y);
			ctx.arc(mid.x, mid.y, w, -i * 10 * RAD, -(i + 1) * 10 * RAD, true);
			ctx.closePath();
			ctx.fill();
		}
	},
	scales: (ctx, { h, w, x, y }) => {
		steps(y, h, CELL / 2).forEach((row, i) => {
			for (const at of steps(x, w)) {
				ctx.beginPath();
				ctx.arc(at + ((i % 2) * CELL) / 2, row, CELL / 2, 0, Math.PI);
				ctx.stroke();
			}
		});
	},
	stripes: (ctx, { h, w, x, y }) => {
		for (const at of steps(x, w + h)) {
			ctx.beginPath();
			ctx.moveTo(at, y);
			ctx.lineTo(at + 11, y);
			ctx.lineTo(at + 11 - h / 2, y + h);
			ctx.lineTo(at - h / 2, y + h);
			ctx.closePath();
			ctx.fill();
		}
	},
	waves: (ctx, box) =>
		drawRows(ctx, box, (at, row) => {
			ctx.quadraticCurveTo(at + CELL / 4, row - 8, at + CELL / 2, row);
			ctx.quadraticCurveTo(at + CELL * 0.75, row + 8, at + CELL, row);
		}),
	zigzag: (ctx, box) =>
		drawRows(ctx, box, (at, row) => {
			ctx.lineTo(at + CELL / 2, row - 9);
			ctx.lineTo(at + CELL, row);
		}),
};

function drawBorder(
	ctx: Ctx,
	border: NonNullable<NameplatePiece["border"]>,
	{ h, w, x, y }: Box
) {
	const width = border.width * 2.5;
	const line = border.style === "double" ? width / 3 : width;
	ctx.strokeStyle = border.colour;
	ctx.lineWidth = line;
	if (border.style === "dashed") {
		ctx.setLineDash([width * 2.5, width * 1.6]);
	} else if (border.style === "dotted") {
		ctx.lineCap = "round";
		ctx.setLineDash([0, width * 2]);
	}
	for (const inset of border.style === "double" ? [0, line * 2] : [0]) {
		ctx.beginPath();
		ctx.roundRect(
			x + inset,
			y + inset,
			w - inset * 2,
			h - inset * 2,
			18 - inset
		);
		ctx.stroke();
	}
	ctx.setLineDash([]);
	ctx.lineCap = "butt";
}

function drawNameplate(
	ctx: Ctx,
	piece: NameplatePiece,
	{ family, mid }: { family: string; mid: number },
	picture: HTMLImageElement | null
) {
	const box: Box = { ...PLATE, x: mid - PLATE.w / 2 };
	ctx.save();
	ctx.fillStyle = PAGE;
	ctx.beginPath();
	ctx.roundRect(box.x - 14, box.y - 26, box.w + 28, box.h + 52, 24);
	ctx.fill();
	ctx.beginPath();
	ctx.roundRect(box.x, box.y, box.w, box.h, 18);
	ctx.save();
	ctx.clip();
	ctx.fillStyle = paintOf(ctx, blendEnds(piece.angle, box), piece.colours);
	ctx.fillRect(box.x, box.y, box.w, box.h);
	if (piece.picture && picture) {
		const { naturalHeight: height, naturalWidth: width } = picture;
		const at = coverBox({ height, width }, piece.picture, box);
		ctx.drawImage(picture, at.x, at.y, at.w, at.h);
	}
	if (piece.pattern !== "none") {
		ctx.fillStyle = "rgb(255 255 255 / 0.55)";
		ctx.strokeStyle = "rgb(255 255 255 / 0.65)";
		ctx.lineWidth = 3;
		PATTERNS[piece.pattern](ctx, box);
	}
	// The page over all of it leaves it as faint as it is behind a name.
	ctx.globalAlpha = 1 - PLATE_STRENGTH;
	ctx.fillStyle = PAGE;
	ctx.fillRect(box.x, box.y, box.w, box.h);
	ctx.restore();
	if (piece.border) {
		drawBorder(ctx, piece.border, box);
	}
	ctx.font = `800 46px ${family}`;
	ctx.textAlign = "center";
	ctx.textBaseline = "middle";
	ctx.fillStyle = "#ffffff";
	ctx.shadowColor = "rgb(0 0 0 / 0.65)";
	ctx.shadowBlur = 12;
	ctx.fillText(SAMPLE_NAME, mid, box.y + box.h / 2);
	ctx.restore();
}

/* ------------------------------- name styles ------------------------------ */

const NAME = { size: 78, width: 300, y: 146 };

/** A name in its colours for a dark page, on a dark plate. */
function drawName(
	ctx: Ctx,
	piece: NamePiece,
	{ family, mid }: { family: string; mid: number }
) {
	const { font, glow, night, outline, spacing, weight } = piece;
	ctx.save();
	ctx.fillStyle = PAGE;
	ctx.beginPath();
	ctx.roundRect(mid - 174, 76, 348, 140, 22);
	ctx.fill();
	const own = font === SITE_FONT ? "" : `"${themeFontFamily(font)}", `;
	ctx.font = `${weight} ${NAME.size}px ${own}${family}`;
	ctx.letterSpacing = `${(spacing / 100) * NAME.size}px`;
	ctx.textAlign = "center";
	ctx.textBaseline = "middle";
	const half = Math.min(NAME.width, ctx.measureText(SAMPLE_NAME).width) / 2;
	const box: Box = { h: 0, w: half * 2, x: mid - half, y: NAME.y };
	if (glow > 0) {
		ctx.shadowColor = night[0] ?? "#ffffff";
		ctx.shadowBlur = glow * 14;
	}
	if (outline) {
		ctx.strokeStyle = outline.colour;
		ctx.lineJoin = "round";
		ctx.lineWidth = outline.width * NAME.size * 0.07;
		ctx.strokeText(SAMPLE_NAME, mid, NAME.y, NAME.width);
		ctx.shadowBlur = 0;
	}
	ctx.fillStyle = paintOf(ctx, blendEnds(90, box), night);
	ctx.fillText(SAMPLE_NAME, mid, NAME.y, NAME.width);
	ctx.restore();
}

/** Draws the look with this id around `mid`, half the picture's side. */
export function drawPiece(
	ctx: Ctx,
	{ family, look, mid }: { family: string; look: string; mid: number },
	image: CanvasImageSource | null
): void {
	const piece = pieceOfId(look);
	const picture = loaded(image);
	switch (piece?.kind) {
		case "frame":
			drawFrame(ctx, piece, mid, picture);
			break;
		case "nameplate":
			drawNameplate(ctx, piece, { family, mid }, picture);
			break;
		case "nameStyle":
			drawName(ctx, piece, { family, mid });
			break;
		default:
	}
}
