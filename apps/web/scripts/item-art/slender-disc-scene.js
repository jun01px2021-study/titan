// The Slender Special Round Disc (titan#1428, #1685), built in code on the
// shared item stage (item-art-stage.js) and the set's worn disc (mode-disc.js).
// Someone cut the label out by hand: a bare wood at night, with the moon round
// the disc's hole and somebody far too tall standing in front of it. Two torn
// notebook pages are taped over its edge. All of it is drawn here.
import {
	DoubleSide,
	Group,
	Mesh,
	MeshPhysicalMaterial,
	PlaneGeometry,
} from "three";
import { canvas2d, colorTexture, noise } from "./item-art-stage.js";
import {
	buildModeDisc,
	discGeometry,
	flatUv,
	MODE_DISC,
	MODE_DISC_VIEW,
	patches,
} from "./mode-disc.js";

const TURN = Math.PI * 2;
const LABEL_THICK = 0.012;

/** The label's edge, cut out with scissors: never quite round. */
const cutEdge = (a) =>
	MODE_DISC.label *
	(0.985 + 0.008 * Math.sin(a * 5 + 1) + 0.006 * Math.sin(a * 11 + 2.4));

/** A bent branch from (x, y), tapering, with twigs of its own. */
function branch(c, rand, x, y, angle, length, width, depth) {
	let [px, py, a] = [x, y, angle];
	const steps = 5;
	for (let i = 0; i < steps; i += 1) {
		a += (rand() - 0.5) * 0.55;
		const nx = px + (Math.cos(a) * length) / steps;
		const ny = py + (Math.sin(a) * length) / steps;
		c.lineWidth = Math.max(0.004, width * (1 - (i / steps) * 0.8));
		c.beginPath();
		c.moveTo(px, py);
		c.lineTo(nx, ny);
		c.stroke();
		if (depth > 0 && i > 0) {
			const side = rand() > 0.5 ? 1 : -1;
			const turn = a + side * (0.5 + rand() * 0.5);
			branch(c, rand, nx, ny, turn, length * 0.45, width * 0.5, depth - 1);
		}
		[px, py] = [nx, ny];
	}
}

/** A bare tree: `[x, width, foot, lean, seed]`, its top out of the picture. */
function tree(c, colour, [x, width, foot, lean, seed], limbs) {
	const rand = noise(seed);
	c.fillStyle = colour;
	c.strokeStyle = colour;
	c.beginPath();
	const left = [];
	const right = [];
	for (let i = 0; i <= 12; i += 1) {
		const t = i / 12;
		const y = foot + (-1.15 - foot) * t;
		const root = i === 0 ? 1.9 : 1;
		const w = (width / 2) * (1 - t * 0.45) * root;
		const cx = x + lean * t + (rand() - 0.5) * width * 0.22;
		left.push([cx - w, y]);
		right.unshift([cx + w, y]);
	}
	for (const [px, py] of [...left, ...right]) {
		c.lineTo(px, py);
	}
	c.closePath();
	c.fill();
	for (let i = 0; i < limbs; i += 1) {
		const t = 0.38 + (i / limbs) * 0.5;
		const side = i % 2 ? 1 : -1;
		const y = foot + (-1.15 - foot) * t;
		const up = -Math.PI / 2 + side * (0.75 + rand() * 0.5);
		const length = 0.26 + rand() * 0.24;
		branch(c, rand, x + lean * t, y, up, length, width * 0.34, 1);
	}
}

/** Fills a closed shape through `points`. */
function shape(c, fill, points) {
	c.fillStyle = fill;
	c.beginPath();
	for (const [x, y] of points) {
		c.lineTo(x, y);
	}
	c.closePath();
	c.fill();
}

/** The tall one, `h` tall with feet at (x, y): no face, arms to the knees. */
function figure(c, x, y, h) {
	c.save();
	c.translate(x, y);
	c.scale(h, h);
	const suit = c.createLinearGradient(-0.12, 0, 0.13, 0);
	suit.addColorStop(0, "#07090c");
	suit.addColorStop(0.62, "#12171b");
	suit.addColorStop(1, "#2d3a3b");
	// Legs, then the long arms, then the jacket over both.
	shape(c, suit, [
		[-0.075, -0.45],
		[0.075, -0.45],
		[0.066, 0],
		[0.014, 0],
		[0.002, -0.36],
		[-0.014, 0],
		[-0.066, 0],
	]);
	for (const side of [-1, 1]) {
		shape(c, suit, [
			[side * 0.085, -0.785],
			[side * 0.13, -0.74],
			[side * 0.142, -0.5],
			[side * 0.132, -0.33],
			[side * 0.106, -0.33],
			[side * 0.104, -0.52],
			[side * 0.07, -0.7],
		]);
		c.fillStyle = "#cfc9ac";
		c.beginPath();
		c.ellipse(side * 0.12, -0.305, 0.013, 0.036, 0, 0, TURN);
		c.fill();
	}
	shape(c, suit, [
		[-0.036, -0.815],
		[0.036, -0.815],
		[0.112, -0.775],
		[0.084, -0.6],
		[0.09, -0.4],
		[-0.09, -0.4],
		[-0.084, -0.6],
		[-0.112, -0.775],
	]);
	shape(c, "#e9e3cb", [
		[-0.034, -0.818],
		[0.034, -0.818],
		[0.002, -0.62],
	]);
	shape(c, "#b3262b", [
		[-0.013, -0.8],
		[0.013, -0.8],
		[0.016, -0.68],
		[0.001, -0.635],
		[-0.013, -0.68],
	]);
	const skin = c.createRadialGradient(0.02, -0.93, 0.01, 0, -0.905, 0.1);
	skin.addColorStop(0, "#fffbe8");
	skin.addColorStop(0.65, "#e4dfc8");
	skin.addColorStop(1, "#97a08e");
	c.fillStyle = skin;
	c.fillRect(-0.02, -0.85, 0.04, 0.045);
	c.beginPath();
	c.ellipse(0, -0.905, 0.057, 0.083, 0, 0, TURN);
	c.fill();
	c.restore();
}

/** The wood, in a frame from -1 to 1 with y pointing down. */
function wood(c) {
	const sky = c.createRadialGradient(0, 0, 0.2, 0, 0.05, 1.08);
	sky.addColorStop(0, "#a9bb92");
	sky.addColorStop(0.26, "#5d8478");
	sky.addColorStop(0.55, "#2a4d4d");
	sky.addColorStop(1, "#0b1a20");
	c.fillStyle = sky;
	c.fillRect(-1.1, -1.1, 2.2, 2.2);
	c.fillStyle = "#ffefae";
	c.beginPath();
	c.arc(0, 0, 0.36, 0, TURN);
	c.fill();
	c.fillStyle = "rgba(186, 176, 124, 0.4)";
	for (const [x, y, r] of [
		[0.17, -0.15, 0.07],
		[0.22, 0.08, 0.045],
		[0.06, 0.22, 0.06],
		[0.05, -0.26, 0.035],
	]) {
		c.beginPath();
		c.arc(x, y, r, 0, TURN);
		c.fill();
	}
	c.lineCap = "round";
	for (const t of [
		[-0.62, 0.06, 0.62, 0.03, 3],
		[0.44, 0.055, 0.6, -0.02, 8],
		[0.72, 0.07, 0.62, 0.02, 5],
		[-0.86, 0.06, 0.6, 0, 11],
	]) {
		tree(c, "#3c625e", t, 4);
	}
	for (const t of [
		[-0.74, 0.1, 0.74, 0.05, 21],
		[0.58, 0.1, 0.74, 0.05, 27],
	]) {
		tree(c, "#183238", t, 5);
	}
	const fog = c.createLinearGradient(0, 0.25, 0, 0.95);
	fog.addColorStop(0, "rgba(118, 152, 130, 0)");
	fog.addColorStop(0.55, "rgba(118, 152, 130, 0.7)");
	fog.addColorStop(1, "rgba(34, 60, 58, 0.9)");
	c.fillStyle = fog;
	c.fillRect(-1.1, 0.2, 2.2, 0.9);
	c.fillStyle = "#0e1c1f";
	c.beginPath();
	c.ellipse(-0.1, 1.18, 1.35, 0.5, -0.04, 0, TURN);
	c.fill();
	for (const t of [
		[-0.93, 0.24, 1.05, 0.04, 33],
		[0.9, 0.26, 1.05, -0.05, 39],
	]) {
		tree(c, "#060c0f", t, 6);
	}
	figure(c, -0.31, 0.86, 1.66);
}

/** The label: the wood on cut paper, creased and a little faded. */
function labelTexture() {
	const s = 2048;
	const [canvas, c] = canvas2d(s, s);
	c.fillStyle = "#dccb9c";
	c.fillRect(0, 0, s, s);
	patches(c, s, 12, 50, ["150, 112, 62", "245, 234, 200"], 0.4);
	c.save();
	c.translate(s / 2, s / 2);
	c.scale(s / 2, s / 2);
	c.beginPath();
	for (let i = 0; i < 180; i += 1) {
		const a = (i / 180) * TURN;
		const r = 0.915 + 0.008 * Math.sin(a * 7) + 0.006 * Math.sin(a * 23 + 1);
		c.lineTo(Math.cos(a) * r, Math.sin(a) * r);
	}
	c.closePath();
	c.clip();
	wood(c);
	c.restore();
	patches(c, s, 90, 70, ["240, 224, 176", "10, 26, 30"], 0.12);
	// Creases, each a light line with its shadow beside it.
	const rand = noise(7);
	c.lineCap = "round";
	for (let i = 0; i < 7; i += 1) {
		const a = rand() * TURN;
		let x = s / 2 + Math.cos(a) * s * 0.47;
		let y = s / 2 + Math.sin(a) * s * 0.47;
		let turn = a + Math.PI + (rand() - 0.5);
		for (let k = 0; k < 6; k += 1) {
			turn += (rand() - 0.5) * 0.6;
			const nx = x + Math.cos(turn) * s * 0.028;
			const ny = y + Math.sin(turn) * s * 0.028;
			for (const [off, tone] of [
				[3, "rgba(8, 16, 18, 0.4)"],
				[0, "rgba(240, 228, 190, 0.5)"],
			]) {
				c.strokeStyle = tone;
				c.lineWidth = 5 - k * 0.6;
				c.beginPath();
				c.moveTo(x + off, y + off);
				c.lineTo(nx + off, ny + off);
				c.stroke();
			}
			[x, y] = [nx, ny];
		}
	}
	// The shadow of the pages, away from the light.
	c.save();
	c.filter = "blur(26px)";
	c.fillStyle = "rgba(4, 10, 12, 0.6)";
	for (const { at, size, turn } of PAGES) {
		const k = s / 2 / MODE_DISC.label;
		const [w, h] = [size[0] * k, size[1] * k];
		c.save();
		c.translate(s / 2 + at[0] * k + 22, s / 2 - at[1] * k + 30);
		c.rotate(-turn);
		c.fillRect(-w / 2, -h / 2, w, h);
		c.restore();
	}
	c.restore();
	return colorTexture(canvas);
}

/** A line through `points` (x, y, x, y...), gone over by a shaking hand. */
function scrawl(c, rand, width, points) {
	c.strokeStyle = "rgba(24, 22, 26, 0.9)";
	c.lineWidth = width;
	for (let pass = 0; pass < 2; pass += 1) {
		c.beginPath();
		for (let i = 0; i < points.length; i += 2) {
			c.lineTo(
				points[i] + (rand() - 0.5) * 9,
				points[i + 1] + (rand() - 0.5) * 9
			);
		}
		c.stroke();
	}
}

/** The front page: a child's drawing of him between two trees. */
function drawFigurePage(c, rand) {
	for (const x of [92, 420]) {
		scrawl(c, rand, 15, [x, 560, x + 6, 130]);
		scrawl(c, rand, 10, [x, 330, x - 52, 236]);
		scrawl(c, rand, 10, [x + 3, 280, x + 58, 190]);
		scrawl(c, rand, 9, [x + 4, 200, x - 34, 130]);
	}
	c.strokeStyle = "rgba(24, 22, 26, 0.95)";
	c.lineWidth = 13;
	c.beginPath();
	c.ellipse(256, 172, 34, 48, 0, 0, TURN);
	c.stroke();
	for (let i = 0; i < 15; i += 1) {
		scrawl(c, rand, 9, [212 + i * 6.4, 236, 216 + i * 5.8, 420]);
	}
	scrawl(c, rand, 14, [214, 246, 168, 440]);
	scrawl(c, rand, 14, [300, 246, 346, 440]);
	scrawl(c, rand, 17, [236, 416, 228, 570]);
	scrawl(c, rand, 17, [276, 416, 286, 570]);
}

/** The page behind: RUN, over and over. */
function drawRunPage(c, rand) {
	for (let i = 0; i < 4; i += 1) {
		c.save();
		c.translate(70 + rand() * 26, 84 + i * 142);
		c.rotate((rand() - 0.5) * 0.12);
		scrawl(c, rand, 15, [0, 100, 0, 0, 66, 16, 62, 48, 4, 54, 74, 102]);
		scrawl(c, rand, 15, [122, 2, 126, 84, 156, 102, 188, 82, 190, 0]);
		scrawl(c, rand, 15, [240, 102, 242, 0, 312, 100, 314, -2]);
		c.restore();
	}
}

const PAGES = [
	{
		at: [0.7, -0.24],
		draw: drawRunPage,
		lift: 0.03,
		seed: 52,
		size: [0.46, 0.6],
		turn: -0.42,
	},
	{
		at: [0.44, -0.55],
		draw: drawFigurePage,
		lift: 0.05,
		seed: 64,
		size: [0.52, 0.68],
		turn: 0.13,
	},
];

/** A page torn out of a notebook, 512 x 672, clear past its ragged edge. */
function pageTexture({ draw, seed }) {
	const [w, h] = [512, 672];
	const [canvas, c] = canvas2d(w, h);
	const rand = noise(seed);
	c.beginPath();
	const edge = (n, at) => {
		for (let i = 0; i < n; i += 1) {
			c.lineTo(...at(i / n, 4 + rand() * 9));
		}
	};
	edge(12, (t, d) => [t * w, d]);
	edge(12, (t, d) => [w - d, t * h]);
	// The bottom is torn right across.
	edge(26, (t, d) => [(1 - t) * w, h - d * 3 - 14 * Math.sin(t * 5) - 14]);
	edge(12, (t, d) => [d, (1 - t) * h]);
	c.closePath();
	c.clip();
	c.fillStyle = "#e8d9ab";
	c.fillRect(0, 0, w, h);
	patches(c, w, seed + 1, 26, ["164, 120, 62", "255, 246, 214"], 0.4);
	c.strokeStyle = "rgba(74, 112, 132, 0.42)";
	c.lineWidth = 4;
	for (let y = 70; y < h; y += 44) {
		c.beginPath();
		c.moveTo(0, y);
		c.lineTo(w, y);
		c.stroke();
	}
	c.lineCap = "round";
	c.lineJoin = "round";
	draw(c, rand);
	// Folded once each way, and brown along the edges.
	const fold = c.createLinearGradient(0, h * 0.47, 0, h * 0.53);
	fold.addColorStop(0, "rgba(90, 66, 34, 0)");
	fold.addColorStop(0.5, "rgba(90, 66, 34, 0.35)");
	fold.addColorStop(0.52, "rgba(255, 248, 220, 0.5)");
	fold.addColorStop(1, "rgba(255, 248, 220, 0)");
	c.fillStyle = fold;
	c.fillRect(0, 0, w, h);
	c.strokeStyle = "rgba(112, 78, 38, 0.3)";
	c.lineWidth = 34;
	c.filter = "blur(10px)";
	c.strokeRect(0, 0, w, h - 40);
	c.filter = "none";
	return colorTexture(canvas);
}

/** A page lying on the disc with its far corner curling up, and its tape. */
function buildPage(page) {
	const [w, h] = page.size;
	const geo = new PlaneGeometry(w, h, 24, 24);
	const pos = geo.getAttribute("position");
	for (let i = 0; i < pos.count; i += 1) {
		const corner = Math.max(0, pos.getX(i) / w - pos.getY(i) / h - 0.25);
		pos.setZ(i, corner ** 2 * 0.28);
	}
	geo.computeVertexNormals();
	const sheet = new Mesh(
		geo,
		new MeshPhysicalMaterial({
			alphaTest: 0.5,
			map: pageTexture(page),
			roughness: 0.85,
			side: DoubleSide,
		})
	);
	const tape = new Mesh(
		new PlaneGeometry(w * 0.46, h * 0.15),
		new MeshPhysicalMaterial({
			color: 0xd9_b8_6c,
			opacity: 0.82,
			roughness: 0.6,
			transparent: true,
		})
	);
	tape.position.set(-w * 0.04, h * 0.48, 0.006);
	tape.rotation.z = -0.12;
	const group = new Group();
	group.add(sheet, tape);
	group.position.set(page.at[0], page.at[1], page.lift);
	group.rotation.z = page.turn;
	return group;
}

function buildLabel() {
	const geo = flatUv(discGeometry(cutEdge, LABEL_THICK, 0), MODE_DISC.label);
	const label = new Mesh(geo, [
		new MeshPhysicalMaterial({ map: labelTexture(), roughness: 0.85 }),
		new MeshPhysicalMaterial({ color: 0xe6_d8_ae, roughness: 0.85 }),
	]);
	const group = new Group();
	group.add(label, ...PAGES.map(buildPage));
	return group;
}

export const slenderDisc = {
	build: () => buildModeDisc(buildLabel(), LABEL_THICK),
	...MODE_DISC_VIEW,
};
