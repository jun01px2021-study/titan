// The Medal Shower (titan#935, #1130). The floor XP badges it drops are TF2's
// Casual rank badge, models/vgui/12v12_badge.mdl, each with a random skin
// (titan-supply floor.sp), so the picture is a shower of real renders of that
// model at a few ranks. The renders are the Official TF2 Wiki's (credited in
// public/art/tf2/CREDITS.md), fetched through render-item-art.ts
// (/remote/<host>/<path>) and laid out by composeItem()
// (item-art-stage.js). The badge's textures ship only with the TF2 client,
// so there is no glTF of it to light on the 3D stage.

const WIKI = "/remote/wiki.teamfortress.com/w/images";

/**
 * Each badge: its wiki file, centre (x, y) and width as shares of the frame,
 * and its tilt in radians. Back to front: the big gold badge goes last.
 */
const BADGES = [
	{ file: "4/49/Casual_Mode_Tier3.png", turn: -0.35, w: 0.34, x: 0.2, y: 0.22 },
	{ file: "d/d4/Casual_Mode_Tier6.png", turn: 0.28, w: 0.32, x: 0.8, y: 0.21 },
	{ file: "e/eb/Level_10_Casual.png", turn: 0.1, w: 0.22, x: 0.5, y: 0.12 },
	{ file: "2/21/Level_100_Casual.png", turn: -0.24, w: 0.3, x: 0.15, y: 0.65 },
	{ file: "4/40/Level_150_Casual.png", turn: 0.21, w: 0.3, x: 0.85, y: 0.64 },
	{ file: "2/22/Casual_Mode_Tier5.png", turn: 0, w: 0.64, x: 0.5, y: 0.58 },
];

const images = [];

export const medalShower = {
	draw(ctx, size) {
		BADGES.forEach((badge, i) => {
			const image = images[i];
			if (!image) {
				throw new Error("medal-shower: load() first");
			}
			const w = badge.w * size;
			const h = (w * image.naturalHeight) / image.naturalWidth;
			ctx.save();
			ctx.translate(badge.x * size, badge.y * size);
			ctx.rotate(badge.turn);
			// A soft contact shadow so the badges read as stacked.
			ctx.shadowColor = "rgba(0, 0, 0, 0.45)";
			ctx.shadowBlur = size * 0.02;
			ctx.shadowOffsetX = size * 0.006;
			ctx.shadowOffsetY = size * 0.014;
			ctx.drawImage(image, -w / 2, -h / 2, w, h);
			ctx.restore();
		});
	},
	async load() {
		const loaded = await Promise.all(
			BADGES.map(async (badge) => {
				const image = new Image();
				image.src = `${WIKI}/${badge.file}`;
				await image.decode();
				return image;
			})
		);
		images.splice(0, images.length, ...loaded);
	},
};
