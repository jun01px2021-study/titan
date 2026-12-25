// The picture of an item that has none (titan#2021): an empty wooden picture
// frame with a "?" on the paper in it, in the look of TF2's painted props.
// Built in code from the parts of the text item props.
import { Group, Mesh, MeshStandardMaterial } from "three";
import { colorTexture } from "./item-art-stage.js";
import { painted, planar, roundedRect, slab, wood } from "./text-prop-parts.js";

/** Of the frame's outside, its bars, and how deep they are. */
const FRAME = { bar: 0.2, deep: 0.16, h: 1.62, w: 1.62 };
const INK = "#4a2f1c";

/** Old paper, darker at its edges, with the mark printed on it. */
function paper(font) {
	const [canvas, c] = painted("#dcc79c", 2021, { dark: 0.1, light: 0.2 });
	const size = canvas.width;
	const edge = c.createRadialGradient(
		size / 2,
		size / 2,
		size * 0.3,
		size / 2,
		size / 2,
		size * 0.72
	);
	edge.addColorStop(0, "rgba(96, 58, 22, 0)");
	edge.addColorStop(1, "rgba(96, 58, 22, 0.5)");
	c.fillStyle = edge;
	c.fillRect(0, 0, size, size);
	c.fillStyle = INK;
	c.font = `${size * 0.86}px ${font}`;
	c.textAlign = "center";
	c.textBaseline = "middle";
	c.fillText("?", size / 2, size * 0.54);
	return new MeshStandardMaterial({
		map: colorTexture(canvas),
		roughness: 0.9,
	});
}

/** One bar of the frame, its grain along it. */
function bar(long, at, turn, seed) {
	const grain = wood("#80562f", seed);
	// A strip of the wood, so its grain is not squeezed.
	grain.map.repeat.set(1, 0.2);
	grain.map.offset.set(0, (seed % 5) / 6);
	const mesh = new Mesh(
		slab(roundedRect(long, FRAME.bar, 0.03), FRAME.deep, 0.03),
		grain
	);
	mesh.position.set(...at);
	mesh.rotation.z = turn;
	return mesh;
}

function frame(font) {
	const { bar: thick, deep, h, w } = FRAME;
	const [x, y] = [(w - thick) / 2, (h - thick) / 2];
	const sheet = new Mesh(
		planar(slab(roundedRect(w - thick, h - thick, 0.02), 0.04, 0.005)),
		paper(font)
	);
	return new Group().add(
		sheet,
		bar(h, [-x, 0, 0], Math.PI / 2, 31),
		bar(h, [x, 0, 0], Math.PI / 2, 47),
		bar(w + 0.1, [0, y, deep * 0.12], 0, 59),
		bar(w + 0.1, [0, -y, deep * 0.12], 0, 73)
	);
}

export const noPicture = {
	build: frame,
	fit: 0.88,
	pose: { x: 0.1, y: -0.36, z: 0.05 },
	shadows: true,
};
