// Consumables that play a trick on the world (#280, #273, #294, #287), on the
// shared item stage (item-art-stage.js):
//
//   mirror               a gold hand mirror, cracked, with a skull in it
//   black-hole           a black ball in a tilted disc of torn-up matter
//   time-controller      a pocket watch with an arrow running backwards
//   royale-emote         a dancing Scout with a gold ribbon round him
//   royale-emote-mythic  a dancing Pyro with a rainbow ribbon round them
//
// The dancers are TF2 Wiki renders (merc-render.js).
import {
	CatmullRomCurve3,
	DoubleSide,
	Float32BufferAttribute,
	Group,
	Mesh,
	MeshBasicMaterial,
	MeshStandardMaterial,
	RingGeometry,
	Shape,
	SphereGeometry,
	TubeGeometry,
	Vector3,
} from "three";
import { disc, ring } from "./event-items-scene.js";
import { canvas2d, colorTexture, noise } from "./item-art-stage.js";
import { standing, wikiRender } from "./merc-render.js";
import { printed } from "./power-items-scene.js";
import {
	ball,
	brass,
	CREAM,
	paint,
	polygon,
	put,
	rod,
	skull,
} from "./text-prop-parts.js";

/** The mirror glass: pale stripes of light and a crack from one hit. */
function glass(c, size) {
	const s = size / 100;
	c.fillStyle = "rgba(255, 255, 255, 0.4)";
	for (const [x, w] of [
		[6, 14],
		[26, 5],
		[78, 9],
	]) {
		c.beginPath();
		c.moveTo(x * s, 100 * s);
		c.lineTo((x + 34) * s, 0);
		c.lineTo((x + 34 + w) * s, 0);
		c.lineTo((x + w) * s, 100 * s);
		c.fill();
	}
	c.strokeStyle = "#33454f";
	c.lineWidth = 1.5 * s;
	c.lineJoin = "bevel";
	for (const line of [
		[78, 18, 66, 28, 70, 40, 58, 52],
		[78, 18, 60, 14, 48, 4],
		[78, 18, 86, 34, 82, 50, 92, 62],
		[78, 18, 90, 10, 100, 12],
		[66, 28, 50, 26, 42, 18],
	]) {
		c.beginPath();
		c.moveTo(line[0] * s, line[1] * s);
		for (let i = 2; i < line.length; i += 2) {
			c.lineTo(line[i] * s, line[i + 1] * s);
		}
		c.stroke();
	}
}

export const mirror = {
	build: () => {
		const g = new Group();
		const gold = brass();
		const oval = new Group();
		oval.add(
			put(disc(1.06), 0.2, 0.04, gold, 0, 0, -0.14),
			put(disc(0.96), 0.04, 0.01, printed("#9cc0cc", 280, glass), 0, 0, 0.07),
			ring(1.02, 0.14, gold)
		);
		oval.children[2].position.z = 0.06;
		oval.scale.y = 1.14;
		const face = skull(0.5, paint("#e9e2cf", 2801, { dark: 0.16 }));
		face.position.set(-0.08, -0.14, 0.1);
		face.scale.z = 0.24;
		g.add(
			oval,
			face,
			ball(0.17, gold, 0, 1.36, 0),
			ball(0.24, gold, 0, -1.34, 0),
			rod(0.15, paint("#6b2f2c", 2803, {}), [0, -1.4], [0, -2.5]),
			ball(0.22, gold, 0, -2.54, 0)
		);
		return g;
	},
	fit: 0.94,
	pose: { x: 0.06, y: -0.34, z: -0.5 },
};

/** The disc's paint: hot at the hole, violet at the edge, in torn streaks. */
function matter() {
	const size = 1024;
	const mid = size / 2;
	const [canvas, c] = canvas2d(size, size);
	const heat = c.createRadialGradient(mid, mid, mid * 0.42, mid, mid, mid);
	heat.addColorStop(0, "#fff0c0");
	heat.addColorStop(0.18, "#f6b23e");
	heat.addColorStop(0.45, "#d9582c");
	heat.addColorStop(0.75, "#8a3a86");
	heat.addColorStop(1, "#4a2d74");
	c.fillStyle = heat;
	c.fillRect(0, 0, size, size);
	const rand = noise(273);
	c.lineCap = "round";
	for (let i = 0; i < 130; i += 1) {
		const from = rand() * Math.PI * 2;
		c.strokeStyle =
			rand() > 0.5 ? "rgba(48, 14, 48, 0.34)" : "rgba(255, 236, 190, 0.34)";
		c.lineWidth = 3 + rand() * 9;
		c.beginPath();
		c.arc(
			mid,
			mid,
			mid * (0.46 + rand() * 0.54),
			from,
			from + 0.4 + rand() * 1.5
		);
		c.stroke();
	}
	return new MeshStandardMaterial({
		emissive: 0xff_ff_ff,
		emissiveIntensity: 0.35,
		emissiveMap: colorTexture(canvas),
		map: colorTexture(canvas),
		roughness: 0.8,
		side: DoubleSide,
	});
}

/** Rocks on their way in: angle, distance, height and size. */
const ROCKS = [
	[0.5, 1.95, 0.34, 0.15],
	[1.5, 2.05, -0.2, 0.1],
	[2.7, 1.9, 0.3, 0.12],
	[4, 2, 0.34, 0.17],
	[5.4, 2.05, -0.26, 0.12],
];

export const blackHole = {
	build: () => {
		const g = new Group();
		const whirl = new Mesh(new RingGeometry(0.86, 1.95, 128, 1), matter());
		whirl.rotation.x = -Math.PI / 2;
		const hole = new Mesh(
			new SphereGeometry(0.82, 64, 48),
			new MeshBasicMaterial({ color: 0x0a_06_12 })
		);
		const rock = paint("#7d6f66", 2731, { dark: 0.3, light: 0.3 });
		g.add(whirl, hole);
		for (const [a, far, y, r] of ROCKS) {
			const one = ball(r, rock, Math.cos(a) * far, y, Math.sin(a) * far, 0.7);
			one.rotation.set(a, a * 2, 0);
			g.add(one);
		}
		// The bent light over the top of the hole, square to the viewer.
		const light = ring(0.9, 0.09, paint("#f8c65a", 2732, { dark: 0.1 }));
		light.rotation.x = -0.42;
		g.add(light);
		return g;
	},
	fit: 0.88,
	pose: { x: 0.42, y: 0, z: -0.3 },
};

/** The watch face: minute marks, four numbers. */
function dial(c, size) {
	const mid = size / 2;
	c.strokeStyle = "#3a2a20";
	c.fillStyle = "#3a2a20";
	for (let i = 0; i < 60; i += 1) {
		const a = (i / 60) * Math.PI * 2;
		const long = i % 5 ? 0.03 : 0.075;
		c.lineWidth = size * (i % 5 ? 0.007 : 0.018);
		c.beginPath();
		c.moveTo(mid + Math.cos(a) * size * 0.45, mid + Math.sin(a) * size * 0.45);
		c.lineTo(
			mid + Math.cos(a) * size * (0.45 - long),
			mid + Math.sin(a) * size * (0.45 - long)
		);
		c.stroke();
	}
	c.textAlign = "center";
	c.textBaseline = "middle";
	c.font = `bold ${size * 0.13}px serif`;
	for (const [text, x, y] of [
		["XII", 0, -0.29],
		["III", 0.29, 0.01],
		["VI", 0, 0.3],
		["IX", -0.29, 0.01],
	]) {
		c.fillText(text, mid + x * size, mid + y * size);
	}
}

/** An arrow bent along the watch, from the right over the top to the left. */
function backwards(r, wide) {
	const from = 0.12;
	const to = Math.PI * 0.86;
	const at = (a, far) => [Math.cos(a) * far, Math.sin(a) * far];
	const s = new Shape();
	s.absarc(0, 0, r + wide / 2, from, to, false);
	s.lineTo(...at(to, r + wide * 1.2));
	s.lineTo(...at(to + 0.42, r));
	s.lineTo(...at(to, r - wide * 1.2));
	s.lineTo(...at(to, r - wide / 2));
	s.absarc(0, 0, r - wide / 2, to, from, true);
	s.closePath();
	return s;
}

export const timeController = {
	build: () => {
		const g = new Group();
		const gold = brass();
		const ink = paint("#2f2620", 2941, {});
		const bow = ring(0.27, 0.07, gold);
		bow.position.set(0, 1.78, 0);
		g.add(
			put(disc(1.14), 0.34, 0.08, gold, 0, 0, -0.3),
			put(disc(1.02), 0.05, 0.01, printed(CREAM, 2942, dial), 0, 0, 0.04),
			ring(1.1, 0.13, gold),
			rod(0.13, gold, [0, 1.16], [0, 1.52]),
			bow,
			rod(0.05, ink, [0, 0], [-0.42, 0.34], 0.16),
			rod(0.04, ink, [0, 0], [0.12, 0.74], 0.18),
			ball(0.1, gold, 0, 0, 0.18, 0.6)
		);
		g.children[2].position.z = 0.06;
		const blue = paint("#3f7fb0", 2943, { dark: 0.16, light: 0.26 });
		const arrow = put(backwards(1.62, 0.26), 0.2, 0.05, blue, 0, 0, 0.02);
		arrow.rotation.z = -0.1;
		const under = arrow.clone();
		under.rotation.z = Math.PI - 0.1;
		g.add(arrow, under);
		return g;
	},
	fit: 0.93,
	pose: { x: 0.08, y: -0.36, z: 0.06 },
};

/** A ribbon that climbs round the dancer, `turns` times. */
function ribbon(turns, material, tint) {
	const points = [];
	for (let i = 0; i <= 80; i += 1) {
		const t = i / 80;
		const a = t * turns * Math.PI * 2 + 0.6;
		const r = 1.28 - t * 0.42;
		points.push(
			new Vector3(Math.cos(a) * r, 0.1 + t * 2.75, Math.sin(a) * r * 0.8)
		);
	}
	const long = 360;
	const geo = new TubeGeometry(
		new CatmullRomCurve3(points),
		long,
		0.1,
		14,
		false
	);
	if (tint) {
		const colors = [];
		const { count } = geo.attributes.position;
		for (let i = 0; i < count; i += 1) {
			colors.push(...tint(Math.floor(i / 15) / long));
		}
		geo.setAttribute("color", new Float32BufferAttribute(colors, 3));
	}
	// Thin at both ends, so it reads as a trail and not as a spring.
	const at = geo.attributes.position;
	const { path } = geo.parameters;
	for (let i = 0; i < at.count; i += 1) {
		const t = Math.floor(i / 15) / long;
		const mid = path.getPointAt(t);
		const thin = Math.sin(Math.PI * t) ** 0.7;
		at.setXYZ(
			i,
			mid.x + (at.getX(i) - mid.x) * thin,
			mid.y + (at.getY(i) - mid.y) * thin,
			mid.z + (at.getZ(i) - mid.z) * thin
		);
	}
	return new Mesh(geo, material);
}

/** A five-pointed star of radius `r`. */
function star(r) {
	const points = [];
	for (let i = 0; i < 10; i += 1) {
		const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
		const far = i % 2 ? r * 0.46 : r;
		points.push([Math.cos(a) * far, Math.sin(a) * far]);
	}
	return polygon(points);
}

/** Stars along the ribbon: x, y, z, size and turn. */
const STARS = [
	[-1.3, 1.1, 0.5, 0.24, 0.2],
	[1.24, 1.9, 0.4, 0.28, -0.3],
	[-1.02, 2.62, 0.2, 0.2, 0.4],
	[1.34, 0.56, 0.6, 0.19, 0.1],
	[0.86, 2.9, 0.1, 0.16, -0.1],
];

/** A dancing merc with a ribbon and stars, on a round stage. */
function dance(file, { high, material, shift = 0, stars, tint }) {
	let merc = null;
	return {
		build: () => {
			const g = new Group();
			const stage = new Mesh(
				new RingGeometry(0, 1.24, 64),
				paint("#5d3a86", 2871, {})
			);
			stage.rotation.x = -Math.PI / 2;
			const rim = ring(1.24, 0.1, brass());
			rim.rotation.x = Math.PI / 2;
			const props = new Group();
			props.add(stage, rim, ribbon(2.1, material(), tint));
			props.rotation.x = 0.26;
			g.add(props, standing(merc, high, shift, 0));
			STARS.forEach(([x, y, z, r, turn], i) => {
				const color = paint(stars[i % stars.length], 2872 + i, {});
				const one = put(star(r), 0.12, 0.03, color, x, y, z);
				one.rotation.set(0.1, -0.3, turn);
				g.add(one);
			});
			return g;
		},
		fit: 0.88,
		async load() {
			merc = await wikiRender(file);
		},
		pose: { x: 0, y: 0, z: 0 },
		shift: [0, -0.03],
	};
}

/** Rainbow colours along the ribbon, `t` from 0 to 1. */
const rainbow = (t) =>
	[0, 1 / 3, 2 / 3].map(
		(k) =>
			0.12 + 0.75 * (0.5 + 0.5 * Math.cos((t * 1.6 - k) * Math.PI * 2)) ** 2
	);

export const royaleEmote = dance("a/ac/Kazotsky_Kick_Scout.png", {
	high: 2.75,
	material: brass,
	stars: ["#f2c14a", "#b98be0"],
});
export const royaleEmoteMythic = dance("a/ab/Kazotsky_Kick_Pyro.png", {
	high: 2.35,
	material: () =>
		new MeshStandardMaterial({ roughness: 0.8, vertexColors: true }),
	shift: -0.05,
	stars: ["#e2574c", "#f2c14a", "#57a85a", "#4d86ad", "#b98be0"],
	tint: rainbow,
});
