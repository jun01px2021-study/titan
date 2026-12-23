// The Random Teleport (titan#1428): TF2's own Teleporter (the TF2 Wiki's
// render) with a wooden sign behind it that only says "?", like the hand
// painted signs on TF2's maps. The sign is built in code on the shared item
// stage (item-art-stage.js).
import { BoxGeometry, Group, Mesh, MeshPhysicalMaterial } from "three";
import { canvas2d, colorTexture, noise } from "./item-art-stage.js";
import { place, wikiRender } from "./merc-render.js";

const BOARD = { d: 0.08, h: 0.92, w: 1.1 };

/** Three weathered planks, with `print` painted over them. */
function planks(seed, print) {
	const w = 880;
	const h = 736;
	const [canvas, c] = canvas2d(w, h);
	const rand = noise(seed);
	const row = h / 3;
	for (let i = 0; i < 3; i += 1) {
		c.fillStyle = ["#a07a4c", "#946f43", "#a98253"][i];
		c.fillRect(0, i * row, w, row);
		for (let k = 0; k < 26; k += 1) {
			const y = i * row + rand() * row;
			c.strokeStyle = `rgba(60, 36, 16, ${0.08 + rand() * 0.16})`;
			c.lineWidth = 1 + rand() * 4;
			c.beginPath();
			c.moveTo(0, y);
			c.bezierCurveTo(w * 0.3, y + 8, w * 0.6, y - 8, w, y + 4);
			c.stroke();
		}
		c.fillStyle = "rgba(34, 18, 8, 0.75)";
		c.fillRect(0, i * row - 4, w, 8);
		for (const x of [48, w - 48]) {
			c.beginPath();
			c.arc(x, (i + 0.5) * row, 10, 0, 7);
			c.fill();
		}
	}
	print?.(c, w, h);
	return new MeshPhysicalMaterial({
		map: colorTexture(canvas),
		roughness: 0.9,
	});
}

function buildSign(font) {
	const wood = planks(7);
	const front = planks(7, (c, w, h) => {
		c.fillStyle = "#9c2f28";
		c.textAlign = "center";
		c.textBaseline = "middle";
		c.font = `620px ${font || "sans-serif"}`;
		c.fillText("?", w / 2, h * 0.54);
	});
	const board = new Mesh(new BoxGeometry(BOARD.w, BOARD.h, BOARD.d), [
		wood,
		wood,
		wood,
		wood,
		front,
		wood,
	]);
	board.position.y = 0.55;
	board.rotation.z = 0.05;
	const post = new Mesh(new BoxGeometry(0.15, 1.7, 0.09), planks(11));
	post.position.set(0, 0.1, -0.085);
	const sign = new Group();
	sign.add(post, board);
	return sign;
}

let teleporter = null;

export const randomTeleport = {
	build: buildSign,
	fit: 0.78,
	async load() {
		teleporter = await wikiRender("0/09/RED_Teleporter.png");
	},
	overlay(ctx, size) {
		place(
			ctx,
			size,
			teleporter,
			{ h: 0.42, w: 0.88, x: 0.06, y: 0.53 },
			{ shadow: true }
		);
	},
	pose: { x: 0.16, y: -0.4, z: 0 },
	shift: [0, -0.06],
};
