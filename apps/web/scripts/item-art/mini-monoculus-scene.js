// The Mini Monoculus (titan#935), built in code on the shared item stage
// (item-art-stage.js): a small floating eyeball with its nerves behind it.
//
//   ball   a glossy, yellowed white with red veins that run in from the back
//   iris   a raised orange ring around a tall black pupil, under a clear dome
//   flesh  a torn red cup around the back and three curled nerves
import {
	CatmullRomCurve3,
	DoubleSide,
	Group,
	Mesh,
	MeshPhysicalMaterial,
	SphereGeometry,
	TubeGeometry,
	Vector3,
} from "three";
import { canvas2d, colorTexture, noise } from "./item-art-stage.js";

const R = 1;

const paint = (color, extra = {}) =>
	new MeshPhysicalMaterial({
		clearcoat: 0.7,
		clearcoatRoughness: 0.25,
		color,
		roughness: 0.45,
		...extra,
	});

/** A cap of a ball around the +z axis, `reach` radians wide. */
function cap(radius, reach) {
	const geo = new SphereGeometry(radius, 128, 64, 0, Math.PI * 2, 0, reach);
	geo.rotateX(Math.PI / 2);
	return geo;
}

/** One vein from the back of the ball (bottom of the map) that forks once. */
function vein(c, rand, start) {
	const step = { x: start.x, y: start.y };
	let { width } = start;
	c.beginPath();
	c.moveTo(step.x, step.y);
	for (let i = 0; i < start.steps; i += 1) {
		step.x += (rand() - 0.5) * 56;
		step.y -= 18 + rand() * 20;
		c.lineTo(step.x, step.y);
		c.lineWidth = Math.max(2, width);
		c.stroke();
		c.beginPath();
		c.moveTo(step.x, step.y);
		width *= 0.9;
		if (!start.fork && i === Math.floor(start.steps / 2)) {
			vein(c, rand, { ...step, fork: true, steps: 6, width });
			c.beginPath();
			c.moveTo(step.x, step.y);
		}
	}
}

/** The white of the eye: the top of the map is the front, the bottom the back. */
function whiteMap() {
	const w = 2048;
	const h = 1024;
	const [canvas, c] = canvas2d(w, h);
	const shade = c.createLinearGradient(0, 0, 0, h);
	shade.addColorStop(0, "#f2e6c2");
	shade.addColorStop(0.5, "#ecd9ac");
	shade.addColorStop(0.8, "#d58f6a");
	shade.addColorStop(1, "#93302a");
	c.fillStyle = shade;
	c.fillRect(0, 0, w, h);
	c.strokeStyle = "rgba(168, 32, 30, 0.8)";
	c.lineCap = "round";
	const rand = noise(935);
	for (let i = 0; i < 26; i += 1) {
		const x = 60 + ((w - 120) * (i + rand() * 0.6)) / 26;
		vein(c, rand, {
			steps: 12 + Math.floor(rand() * 9),
			width: 9 + rand() * 5,
			x,
			y: h * 0.86,
		});
	}
	return colorTexture(canvas);
}

/** The iris: spokes from a dark rim to a bright ring (top of the map: centre). */
function irisMap() {
	const w = 1024;
	const h = 256;
	const [canvas, c] = canvas2d(w, h);
	const shade = c.createLinearGradient(0, 0, 0, h);
	shade.addColorStop(0, "#ffd23c");
	shade.addColorStop(0.55, "#f0801c");
	shade.addColorStop(0.88, "#a8300e");
	shade.addColorStop(1, "#3c0d08");
	c.fillStyle = shade;
	c.fillRect(0, 0, w, h);
	const rand = noise(90);
	for (let x = 0; x < w; x += 9) {
		c.fillStyle = rand() > 0.5 ? "rgba(255,226,120,0.4)" : "rgba(110,24,6,0.4)";
		c.fillRect(x, h * (0.2 + rand() * 0.3), 4, h * (0.3 + rand() * 0.3));
	}
	return colorTexture(canvas);
}

function buildEye() {
	const eye = new Group();
	const ball = new SphereGeometry(R, 160, 120);
	ball.rotateX(Math.PI / 2);
	eye.add(new Mesh(ball, paint(0xff_ff_ff, { map: whiteMap() })));
	eye.add(
		new Mesh(cap(R * 1.015, 0.52), paint(0xff_ff_ff, { map: irisMap() }))
	);
	const pupil = new Mesh(
		new SphereGeometry(0.2, 64, 48),
		paint(0x0c_08_0a, { roughness: 0.2 })
	);
	pupil.scale.set(0.62, 1.45, 0.3);
	pupil.position.z = R * 0.985;
	eye.add(pupil);
	const dome = new Mesh(
		cap(R * 0.72, 0.86),
		paint(0xff_ff_ff, {
			clearcoat: 1,
			clearcoatRoughness: 0.03,
			depthWrite: false,
			opacity: 0.16,
			roughness: 0.04,
			transparent: true,
		})
	);
	dome.position.z = R * 0.37;
	eye.add(dome);
	return eye;
}

/** The torn cup around the back: a ball cap whose edge goes up and down. */
function buildCup(flesh) {
	const geo = new SphereGeometry(R * 1.06, 180, 48, 0, Math.PI * 2, 0, 1.02);
	const pos = geo.getAttribute("position");
	for (let i = 0; i < pos.count; i += 1) {
		const x = pos.getX(i);
		const y = pos.getY(i);
		const z = pos.getZ(i);
		const angle = Math.atan2(z, x);
		const edge = Math.max(0, (1.06 - y) / 0.5) ** 2;
		const tear = Math.sin(angle * 5) * 0.12 + Math.sin(angle * 9 + 1) * 0.06;
		pos.setXYZ(i, x, y - edge * tear, z);
	}
	geo.computeVertexNormals();
	geo.rotateX(-Math.PI / 2);
	return new Mesh(geo, flesh);
}

/** A nerve: a tube through these points, with a round end. */
function nerve(points, radius, flesh) {
	const group = new Group();
	const curve = new CatmullRomCurve3(points.map((p) => new Vector3(...p)));
	const end = new Mesh(new SphereGeometry(radius, 40, 28), flesh);
	end.position.copy(curve.getPoint(1));
	group.add(new Mesh(new TubeGeometry(curve, 120, radius, 32), flesh), end);
	return group;
}

export const miniMonoculus = {
	build() {
		const item = new Group();
		const flesh = paint(0xa8_2a_2c, { side: DoubleSide });
		const dark = paint(0x7c_1c_24);
		item.add(
			buildEye(),
			buildCup(flesh),
			nerve(
				[
					[0, -0.1, -0.95],
					[0.1, -0.35, -1.35],
					[-0.1, -0.85, -1.55],
					[0.15, -1.25, -1.3],
				],
				0.16,
				flesh
			),
			nerve(
				[
					[-0.3, 0.1, -0.9],
					[-0.7, 0, -1.3],
					[-1.05, -0.4, -1.4],
					[-1.1, -0.85, -1.15],
				],
				0.1,
				dark
			),
			nerve(
				[
					[0.3, 0.2, -0.9],
					[0.6, 0.45, -1.35],
					[1, 0.3, -1.65],
					[1.15, -0.1, -1.6],
				],
				0.09,
				dark
			)
		);
		return item;
	},
	fit: 0.9,
	pose: { x: 0.12, y: 0.62, z: 0 },
};
