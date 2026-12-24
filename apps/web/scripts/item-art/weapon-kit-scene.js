// The Weapon Repair Kit (titan#1658) and the Weapon Reinforcement Kit
// (titan#1844), on the shared item stage (item-art-stage.js), redrawn as TF2
// backpack items (titan#1896):
//
//   weapon-repair-kit         the Engineer's own red toolbox with his wrench
//   weapon-reinforcement-kit  a bolted armour plate with two chevrons up
//
// The toolbox and the wrench are the game's models with their own textures,
// as titan.tf serves them (tools/tf-assets), credited in
// public/art/tf2/CREDITS.md. The plate is painted to sit next to them.
import {
	Float32BufferAttribute,
	Group,
	Mesh,
	MeshStandardMaterial,
	Vector3,
} from "three";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { canvas2d, colorTexture, noise } from "./item-art-stage.js";
import { polygon, put, slab } from "./text-prop-parts.js";

const MODELS = "/remote/titan.tf/assets/tf/models/weapons/c_models";

/**
 * A TF2 weapon model as a plain mesh, centred, its longest side 1 unit and
 * its paint `light` times as bright.
 */
async function weaponModel(name, light = 1) {
	const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
	const { scene } = await loader.loadAsync(`${MODELS}/${name}/${name}.glb`);
	scene.updateMatrixWorld(true);
	let skinned = null;
	scene.traverse((o) => {
		skinned ??= o.isSkinnedMesh ? o : null;
	});
	// The skeleton only holds it still: write the pose into the points.
	const geometry = skinned.geometry.clone();
	const points = [];
	const at = new Vector3();
	for (let i = 0; i < geometry.attributes.position.count; i += 1) {
		skinned.getVertexPosition(i, at).applyMatrix4(skinned.matrixWorld);
		points.push(at.x, at.y, at.z);
	}
	geometry.setAttribute("position", new Float32BufferAttribute(points, 3));
	geometry.deleteAttribute("normal");
	geometry.computeVertexNormals();
	geometry.center();
	const size = geometry.boundingBox.getSize(at);
	const s = 1 / Math.max(size.x, size.y, size.z);
	geometry.scale(s, s, s);
	const { material } = skinned;
	material.color.multiplyScalar(light);
	return new Mesh(geometry, material);
}

let toolbox = null;
let wrench = null;

/** Fetches the toolbox and the wrench, once. */
export async function loadTools() {
	toolbox ??= await weaponModel("c_toolbox");
	// The game's black iron would vanish on dark tiles.
	wrench ??= await weaponModel("c_wrench", 3.6);
}

/** The toolbox as it stands, its front to the viewer, 2.2 units wide. */
function standingToolbox() {
	const g = new Group();
	const box = toolbox.clone();
	box.rotation.x = Math.PI / 2;
	g.add(box);
	g.scale.setScalar(2.2);
	return g;
}

/** The wrench on its side, its head up, `long` units from end to end. */
export function uprightWrench(long) {
	const flat = new Group();
	const model = wrench.clone();
	model.rotation.y = -Math.PI / 2;
	flat.add(model);
	flat.rotation.z = Math.PI / 2;
	const g = new Group();
	g.add(flat);
	g.scale.setScalar(long);
	return g;
}

export const weaponRepairKit = {
	build: () => {
		const g = new Group();
		const tool = uprightWrench(2.5);
		tool.position.set(-0.72, 0.16, 0.8);
		tool.rotation.set(-0.12, -0.3, 0.42);
		g.add(standingToolbox(), tool);
		return g;
	},
	fit: 0.95,
	load: loadTools,
	pose: { x: 0.28, y: -0.45, z: 0 },
	real: true,
	shadows: true,
};

/** A square with its corners cut off. */
function cutSquare(half, cut) {
	return [
		[-half + cut, -half],
		[half - cut, -half],
		[half, -half + cut],
		[half, half - cut],
		[half - cut, half],
		[-half + cut, half],
		[-half, half - cut],
		[-half, -half + cut],
	];
}

/**
 * Painted armour: square brush marks like the toolbox has, darker to the
 * bottom, with chips of `bare` metal showing along the edges it is given.
 * `tall` is how much higher than wide the painted face is.
 */
export function armour(
	base,
	bare,
	seed,
	{ brush = 1, chips = 0, edges = [], print, tall = 1 } = {}
) {
	const size = 768;
	const [canvas, c] = canvas2d(size, size);
	c.fillStyle = base;
	c.fillRect(0, 0, size, size);
	c.globalAlpha = brush;
	const rand = noise(seed + 7);
	for (let i = 0; i < 34; i += 1) {
		c.fillStyle =
			rand() > 0.5 ? "rgba(255, 240, 214, 0.06)" : "rgba(16, 12, 14, 0.08)";
		const w = (80 + rand() * 230) * tall;
		const h = 60 + rand() * 190;
		c.fillRect(rand() * (size + w) - w, rand() * (size + h) - h, w, h);
	}
	print?.(c, size);
	const shade = c.createLinearGradient(0, 0, 0, size);
	shade.addColorStop(0, "rgba(255, 240, 214, 0.14)");
	shade.addColorStop(0.45, "rgba(0, 0, 0, 0)");
	shade.addColorStop(1, "rgba(14, 10, 12, 0.34)");
	c.fillStyle = shade;
	c.fillRect(0, 0, size, size);
	c.fillStyle = bare;
	c.strokeStyle = bare;
	for (let i = 0; i < chips; i += 1) {
		c.globalAlpha = 0.3 + rand() * 0.4;
		c.lineWidth = 1.5 + rand() * 2.5;
		const [x, y] = [rand() * size, rand() * size];
		c.beginPath();
		c.moveTo(x, y);
		c.lineTo(x + (rand() - 0.3) * 120, y + (rand() - 0.6) * 90);
		c.stroke();
	}
	c.globalAlpha = 0.9;
	for (const [[x1, y1], [x2, y2]] of edges) {
		const along = Math.atan2(y2 - y1, x2 - x1);
		for (let i = 0; i < 5; i += 1) {
			const t = i < 2 ? i : rand();
			const long = i < 2 ? 22 + rand() * 30 : 6 + rand() * 34;
			c.save();
			c.translate((x1 + (x2 - x1) * t) * size, (y1 + (y2 - y1) * t) * size);
			c.rotate(along);
			c.beginPath();
			// A jagged flake lying along the edge.
			for (let k = 0; k <= 10; k += 1) {
				const a = (k / 10) * Math.PI * 2;
				const r = 0.55 + rand() * 0.6;
				c.lineTo(Math.cos(a) * long * r, Math.sin(a) * (3 + rand() * 6));
			}
			c.fill();
			c.restore();
		}
	}
	c.globalAlpha = 1;
	return new MeshStandardMaterial({
		map: colorTexture(canvas),
		metalness: 0.1,
		roughness: 0.66,
	});
}

/**
 * Where slab() prints a point of an outline on its front: [x, y] shares of
 * the texture, for a slab of `points` that is `depth` deep.
 */
function printer(points, depth, bevel) {
	const xs = points.map(([x]) => x);
	const ys = points.map(([, y]) => y);
	const [l, b] = [Math.min(...xs) - bevel, Math.min(...ys) - bevel];
	const w = Math.max(...xs) + bevel - l;
	const h = Math.max(...ys) + bevel - b;
	return ([x, y]) => [(x + depth * 0.6 - l) / w, 1 - (y + depth * 0.6 - b) / h];
}

/** A painted slab of `points`, chipped along its edges. */
function armourSlab(points, depth, colour, bare, seed, options = {}) {
	const bevel = 0.045;
	const at = printer(points, depth, bevel);
	const edges = points.map((p, i) => [
		at(p),
		at(points[(i + 1) % points.length]),
	]);
	const { print } = options;
	const xs = points.map(([x]) => x);
	const ys = points.map(([, y]) => y);
	const tall =
		(Math.max(...ys) - Math.min(...ys)) / (Math.max(...xs) - Math.min(...xs));
	return new Mesh(
		slab(polygon(points), depth, bevel),
		armour(colour, bare, seed, {
			chips: 6,
			edges,
			tall,
			...options,
			print: print && ((c, size) => print(c, size, at)),
		})
	);
}

/** A hex bolt on a washer, `r` wide, standing on z = 0. */
export function hexBolt(r, metal, dark, turn) {
	const ring = (n, by) =>
		polygon(
			Array.from({ length: n }, (_, i) => {
				const a = (i / n) * Math.PI * 2 + turn;
				return [Math.cos(a) * r * by, Math.sin(a) * r * by];
			})
		);
	const g = new Group();
	g.add(
		put(ring(32, 0.92), r * 0.26, r * 0.08, dark),
		put(ring(6, 0.62), r * 0.85, r * 0.12, metal, 0, 0, r * 0.24)
	);
	return g;
}

/** A chevron pointing up, its inner corner at (0, y). */
const chevron = (y) => [
	[0, y + 0.3],
	[0.5, y - 0.14],
	[0.5, y - 0.44],
	[0, y],
	[-0.5, y - 0.44],
	[-0.5, y - 0.14],
];

/** Two worn chevrons, painted with a stencil like the toolbox's number. */
function chevrons(c, size, at) {
	c.fillStyle = "#f0a243";
	for (const y of [0.32, -0.32]) {
		c.beginPath();
		for (const point of chevron(y)) {
			const [u, v] = at(point);
			c.lineTo(u * size, v * size);
		}
		c.fill();
	}
}

const STEEL = "#7b7f7d";
const BARE = "#b3b5ae";

/** A steel strap down one side of the plate, with a bolt at each end. */
function strap(side, seed) {
	const g = new Group();
	const outer = side * 1.18;
	const inner = side * 0.66;
	const cut = side * 0.86;
	g.add(
		armourSlab(
			[
				[inner, -1.16],
				[cut, -1.16],
				[outer, -0.84],
				[outer, 0.84],
				[cut, 1.16],
				[inner, 1.16],
			],
			0.16,
			STEEL,
			BARE,
			seed,
			{ chips: 3 }
		)
	);
	const metal = armour("#6f726d", BARE, seed + 1, { brush: 0.4 });
	const dark = armour("#4c4f4d", BARE, seed + 2);
	for (const [i, y] of [0.68, -0.68].entries()) {
		const bolt = hexBolt(0.25, metal, dark, 0.2 + i * 0.5);
		bolt.position.set(side * 0.91, y, 0.15);
		g.add(bolt);
	}
	return g;
}

export const weaponReinforcementKit = {
	build: () => {
		const g = new Group();
		const under = armourSlab(cutSquare(1.1, 0.3), 0.16, "#55595a", BARE, 1843);
		const face = armourSlab(cutSquare(1.1, 0.3), 0.26, "#4f6f8b", BARE, 1844, {
			print: chevrons,
		});
		face.position.z = 0.15;
		g.add(under, face);
		for (const side of [-1, 1]) {
			const one = strap(side, 1850 + side * 4);
			one.position.z = 0.38;
			g.add(one);
		}
		return g;
	},
	fit: 0.92,
	pose: { x: 0.3, y: 0.55, z: 0 },
	real: true,
	shadows: true,
};
