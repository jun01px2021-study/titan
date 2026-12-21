// The Crumpkin Patch (titan#891). It throws a few crumpkins, Halloween's crit
// candy pickup (models/props_halloween/pumpkin_loot.mdl, titan-supply
// floor.sp), around the user, so the picture is a small patch of real renders
// of that model. The render is the Official TF2 Wiki's (credited in
// public/art/tf2/CREDITS.md), fetched through render-item-art.ts
// (/remote/<host>/<path>) and laid out on the shared glow by composeItem()
// (item-art-stage.js), like the Medal Shower.

const PUMPKIN = "/remote/wiki.teamfortress.com/w/images/6/64/Pumpkin.png";

/**
 * Each crumpkin: centre (x, y) and width as shares of the frame, its tilt in
 * radians and whether it is drawn mirrored. Back to front: the big one goes last.
 */
const CRUMPKINS = [
	{ flip: true, turn: -0.22, w: 0.38, x: 0.24, y: 0.34 },
	{ flip: false, turn: 0.2, w: 0.38, x: 0.76, y: 0.34 },
	{ flip: false, turn: 0, w: 0.6, x: 0.5, y: 0.6 },
];

let image = null;

export const crumpkinPatch = {
	draw(ctx, size) {
		if (!image) {
			throw new Error("crumpkin-patch: load() first");
		}
		for (const c of CRUMPKINS) {
			const w = c.w * size;
			const h = (w * image.naturalHeight) / image.naturalWidth;
			ctx.save();
			ctx.translate(c.x * size, c.y * size);
			ctx.rotate(c.turn);
			if (c.flip) {
				ctx.scale(-1, 1);
			}
			// A soft contact shadow so the crumpkins read as a pile.
			ctx.shadowColor = "rgba(0, 0, 0, 0.45)";
			ctx.shadowBlur = size * 0.02;
			ctx.shadowOffsetX = size * 0.006;
			ctx.shadowOffsetY = size * 0.014;
			ctx.drawImage(image, -w / 2, -h / 2, w, h);
			ctx.restore();
		}
	},
	glow: [255, 140, 40],
	async load() {
		const loaded = new Image();
		loaded.src = PUMPKIN;
		await loaded.decode();
		image = loaded;
	},
};
