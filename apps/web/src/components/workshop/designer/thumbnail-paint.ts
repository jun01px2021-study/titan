/** What the card picture (./thumbnail-draw) draws in a title's or a can's paint. */
type Ctx = CanvasRenderingContext2D;

/** CSS colours from left to right, `half` either side of `mid`. */
export function paintAcross(
	ctx: Ctx,
	colors: readonly string[],
	mid: number,
	half: number
): CanvasGradient {
	const paint = ctx.createLinearGradient(mid - half, 0, mid + half, 0);
	colors.forEach((color, i) => {
		paint.addColorStop(colors.length > 1 ? i / (colors.length - 1) : 0, color);
	});
	return paint;
}

/** A Paint Can: an open can, its paint across the label and in the lid. */
export function drawPaintCan(
	ctx: Ctx,
	colors: readonly string[],
	mid: number
): void {
	const paint = paintAcross(ctx, colors, mid, 72);
	// The handle, behind the can.
	ctx.strokeStyle = "rgb(255 255 255 / 0.55)";
	ctx.lineWidth = 5;
	ctx.beginPath();
	ctx.arc(mid, 98, 62, Math.PI, 0);
	ctx.stroke();
	ctx.fillStyle = "#c9ced6";
	ctx.beginPath();
	ctx.roundRect(mid - 76, 92, 152, 148, 14);
	ctx.fill();
	ctx.fillStyle = paint;
	ctx.fillRect(mid - 76, 126, 152, 84);
	ctx.fillStyle = "#e6e9ee";
	ctx.beginPath();
	ctx.ellipse(mid, 94, 80, 20, 0, 0, Math.PI * 2);
	ctx.fill();
	ctx.fillStyle = paint;
	ctx.beginPath();
	ctx.ellipse(mid, 94, 68, 14, 0, 0, Math.PI * 2);
	ctx.fill();
}
