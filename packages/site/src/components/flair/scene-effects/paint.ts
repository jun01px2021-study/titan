// The little pictures of the moving effects (#1835), drawn once per colour
// and then only copied (show.ts). Each painter draws in a box from -50 to 50;
// what points somewhere points up.
import { inkOn } from "@hype/contracts/theme-readable";

export type Pen = CanvasRenderingContext2D;
export type Painter = (pen: Pen, colour: string) => void;

const TURN = Math.PI * 2;
const OUTLINE = "#00000055";
const SHINE = "#ffffffb3";
const INK = "#1b1b22";

const fill = (pen: Pen, path: string, style: string): void => {
	pen.fillStyle = style;
	pen.fill(new Path2D(path));
};
const stroke = (pen: Pen, path: string, style: string, width: number): void => {
	pen.strokeStyle = style;
	pen.lineWidth = width;
	pen.lineCap = "round";
	pen.lineJoin = "round";
	pen.stroke(new Path2D(path));
};
const disc = (
	pen: Pen,
	[x, y, r]: readonly [x: number, y: number, r: number],
	style: string
): void => {
	pen.fillStyle = style;
	pen.beginPath();
	pen.arc(x, y, r, 0, TURN);
	pen.fill();
};
/** A shape in the colour, with a soft dark edge so it shows on any scene. */
const shape =
	(path: string, more?: Painter): Painter =>
	(pen, colour) => {
		stroke(pen, path, OUTLINE, 3);
		fill(pen, path, colour);
		more?.(pen, colour);
	};

/** A point of light that fades out to its edge. */
export const glow: Painter = (pen, colour) => {
	const light = pen.createRadialGradient(0, 0, 0, 0, 0, 50);
	light.addColorStop(0, "#ffffff");
	light.addColorStop(0.16, colour);
	light.addColorStop(0.42, `${colour}66`);
	light.addColorStop(1, `${colour}00`);
	disc(pen, [0, 0, 50], light as unknown as string);
};
/** A short line that is bright in front: rain, a shooting star. */
const streak =
	(width: number): Painter =>
	(pen, colour) => {
		const light = pen.createLinearGradient(0, -50, 0, 50);
		light.addColorStop(0, colour);
		light.addColorStop(1, `${colour}00`);
		pen.fillStyle = light;
		pen.beginPath();
		pen.moveTo(0, 50);
		pen.lineTo(-width, -50 + width);
		pen.arc(0, -50 + width, width, Math.PI, 0);
		pen.closePath();
		pen.fill();
	};

const flake: Painter = (pen, colour) => {
	pen.save();
	for (let arm = 0; arm < 6; arm += 1) {
		stroke(
			pen,
			"M0 0V-44M0-22L-11-33M0-22L11-33M0-34L-7-41M0-34L7-41",
			colour,
			5
		);
		pen.rotate(TURN / 6);
	}
	pen.restore();
};
const softFlake: Painter = (pen, colour) => {
	const light = pen.createRadialGradient(0, 0, 4, 0, 0, 30);
	light.addColorStop(0, colour);
	light.addColorStop(1, `${colour}00`);
	pen.fillStyle = light;
	pen.fillRect(-50, -50, 100, 100);
};

const LEAF = "M0-46C26-28 32 4 0 40C-32 4-26-28 0-46Z";
const MAPLE =
	"M0-46L8-26L22-34L19-16L42-18L32-2L40 8L16 16L18 26L3 22V46H-3V22L-18 26L-16 16L-40 8L-32-2L-42-18L-19-16L-22-34L-8-26Z";
const leaves: readonly Painter[] = [
	shape(LEAF, (pen) => stroke(pen, "M0-34V48M0-8L12-18M0 8L-13-3", OUTLINE, 3)),
	shape(MAPLE, (pen) => stroke(pen, "M0-26V40", OUTLINE, 3)),
];
const petal = shape("M0 42C-34 18-30-26-8-42L0-32L8-42C30-26 34 18 0 42Z");
const feather = shape(
	"M4 48C0 30-20 18-18-8C-16-32 4-46 16-48C24-26 20 6 4 26Z",
	(pen) =>
		stroke(pen, "M4 48C2 20 4-16 14-42M4 6L-13-6M6-10L-10-22", OUTLINE, 3)
);
const wings: Painter = (pen, colour) => {
	const wing =
		"M2-4C14-42 46-44 46-22C46-6 26 2 4 2C28 2 38 14 32 28C24 44 6 30 2 8Z";
	for (const side of [1, -1]) {
		pen.save();
		pen.scale(side, 1);
		stroke(pen, wing, INK, 5);
		fill(pen, wing, colour);
		disc(pen, [32, -22, 5], SHINE);
		disc(pen, [23, 21, 4], SHINE);
		pen.restore();
	}
	stroke(pen, "M0-14V24M0-14L-8-30M0-14L8-30", INK, 5);
};

const SPARKLE =
	"M0-48C4-12 12-4 48 0C12 4 4 12 0 48C-4 12-12 4-48 0C-12-4-4-12 0-48Z";
const sparkle: Painter = (pen, colour) => {
	fill(pen, SPARKLE, colour);
	disc(pen, [0, 0, 7], "#ffffff");
};

const strip: Painter = (pen, colour) => {
	pen.fillStyle = colour;
	pen.fillRect(-20, -34, 40, 68);
};
const ribbon: Painter = (pen, colour) =>
	stroke(pen, "M-10-40C30-26-34-10 6 4C36 16-24 26 10 40", colour, 10);
const dot: Painter = (pen, colour) => disc(pen, [0, 0, 26], colour);

const balloon: Painter = (pen, colour) => {
	stroke(pen, "M0 18C10 28-8 36 2 48", "#8a8a94", 2.5);
	shape(
		"M0-48C24-48 32-30 28-12C24 4 8 14 3 16L7 22H-7L-3 16C-8 14-24 4-28-12C-32-30-24-48 0-48Z"
	)(pen, colour);
	stroke(pen, "M-16-26C-15-34-10-38-5-40", SHINE, 5);
};
const bubble: Painter = (pen, colour) => {
	const skin = pen.createRadialGradient(0, 0, 24, 0, 0, 44);
	skin.addColorStop(0, `${colour}00`);
	skin.addColorStop(0.8, `${colour}4d`);
	skin.addColorStop(1, `${colour}d9`);
	pen.fillStyle = skin;
	pen.beginPath();
	pen.arc(0, 0, 44, 0, TURN);
	pen.fill();
	stroke(pen, "M-28-12C-24-24-14-30-4-32", "#ffffffd9", 6);
	disc(pen, [20, 20, 4], SHINE);
};
const heart = shape(
	"M0 42C-52 8-48-36-22-38C-10-39-3-30 0-22C3-30 10-39 22-38C48-36 52 8 0 42Z",
	(pen) => stroke(pen, "M-32-10C-32-20-26-26-20-27", SHINE, 5)
);
const notes: readonly Painter[] = [
	shape(
		"M6-44H12C14-28 34-26 30-4C26-14 18-18 12-18V24C12 38-4 46-16 42C-28 36-24 18-8 16C-2 15 3 17 6 18Z"
	),
	shape(
		"M-20-40L34-46V22C34 34 20 40 10 36C0 30 4 16 18 14C22 14 25 15 27 16V-24L-13-20V30C-13 42-27 48-37 44C-47 38-43 24-29 22C-25 22-22 23-20 24Z"
	),
];

const note: Painter = (pen, colour) => {
	shape("M-48-22H48V22H-48Z")(pen, colour);
	stroke(pen, "M-41-15H41V15H-41Z", "#ffffff73", 2.5);
	disc(pen, [0, 0, 12], "#ffffff8c");
	pen.fillStyle = colour;
	pen.font = "bold 20px system-ui, sans-serif";
	pen.textAlign = "center";
	pen.textBaseline = "middle";
	pen.fillText("$", 0, 1);
	disc(pen, [-32, 0, 4], "#ffffff73");
	disc(pen, [32, 0, 4], "#ffffff73");
};
const coin: Painter = (pen, colour) => {
	disc(pen, [0, 0, 44], OUTLINE);
	disc(pen, [0, 0, 41], colour);
	pen.strokeStyle = "#00000040";
	pen.lineWidth = 4;
	pen.beginPath();
	pen.arc(0, 0, 32, 0, TURN);
	pen.stroke();
	fill(pen, "M0-22L6-7L22-6L10 4L14 20L0 11L-14 20L-10 4L-22-6L-6-7Z", SHINE);
};

const gear =
	(teeth: number): Painter =>
	(pen, colour) => {
		const path: string[] = [];
		for (let i = 0; i < teeth * 4; i += 1) {
			const out = i % 4 < 2 ? 47 : 37;
			const at = ((i + (i % 2 === 0 ? 0.18 : -0.18)) / (teeth * 4)) * TURN;
			path.push(
				`${(Math.cos(at) * out).toFixed(1)} ${(Math.sin(at) * out).toFixed(1)}`
			);
		}
		const ring = `M${path.join("L")}Z`;
		pen.save();
		stroke(pen, ring, OUTLINE, 2.5);
		// Even-odd leaves the holes open, so the scene shows through.
		const holes = [0, 1, 2, 3, 4]
			.map((i) => {
				const at = (i / 5) * TURN;
				const [x, y] = [Math.cos(at) * 23, Math.sin(at) * 23];
				return `M${x + 7} ${y}A7 7 0 1 0 ${x - 7} ${y}A7 7 0 1 0 ${x + 7} ${y}Z`;
			})
			.join("");
		pen.fillStyle = colour;
		pen.fill(
			new Path2D(`${ring}${holes}M8 0A8 8 0 1 0-8 0A8 8 0 1 0 8 0Z`),
			"evenodd"
		);
		pen.restore();
	};

const rocket: Painter = (pen, colour) => {
	fill(pen, "M-9 24C-14 36-4 40 0 50C4 40 14 36 9 24Z", "#ff9d2e");
	fill(pen, "M-5 24C-7 32-2 34 0 41C2 34 7 32 5 24Z", "#fff0a8");
	shape("M-12 6L-24 24V30L-10 22ZM12 6L24 24V30L10 22Z")(pen, "#55585f");
	shape("M0-50C12-38 14-18 12 24H-12C-14-18-12-38 0-50Z")(pen, colour);
	fill(pen, "M0-50C7-43 11-34 12-24H-12C-11-34-7-43 0-50Z", "#3f434b");
	stroke(pen, "M-6-16V18", "#ffffff66", 3);
};
/** The words over a player who was hit hard. */
const words =
	(text: string): Painter =>
	(pen, colour) => {
		pen.font = "italic 900 24px system-ui, sans-serif";
		pen.textAlign = "center";
		pen.textBaseline = "middle";
		pen.lineJoin = "round";
		pen.lineWidth = 6;
		pen.strokeStyle = inkOn(colour);
		const wide = 94 / Math.max(94, pen.measureText(text).width);
		pen.save();
		pen.scale(wide, wide);
		pen.strokeText(text, 0, 0);
		pen.fillStyle = colour;
		pen.fillText(text, 0, 0);
		pen.restore();
	};
const hats: readonly Painter[] = [
	// A top hat, a hard hat, a cap and a party hat.
	(pen, colour) => {
		shape("M-24 18L-28-38C-10-44 10-44 28-38L24 18Z")(pen, colour);
		fill(pen, "M-25 4L-24 18H24L25 4C10 9-10 9-25 4Z", "#c8322b");
		shape("M-46 18C-20 10 20 10 46 18C48 30 20 34 0 34C-20 34-48 30-46 18Z")(
			pen,
			colour
		);
	},
	(pen) => {
		shape("M-36 16C-38-22-16-36 0-36C16-36 38-22 36 16Z")(pen, "#f0b323");
		fill(pen, "M-7-35H7V16H-7Z", "#ffd262");
		shape("M-46 16H46C48 28 24 28 0 28C-24 28-48 28-46 16Z")(pen, "#d99a12");
	},
	(pen) => {
		shape("M-34 12C-36-20-18-32 0-32C18-32 34-20 32 12Z")(pen, "#3f6fb5");
		shape("M-34 12C-14 4 20 6 48 20C44 28 6 24-34 20Z")(pen, "#2c5088");
		disc(pen, [-1, -32, 4], "#2c5088");
	},
	(pen) => {
		shape("M0-44L28 34C10 42-10 42-28 34Z")(pen, "#c04fbf");
		stroke(pen, "M-10-14L14-2M-18 8L20 22", "#ffe066", 6);
		disc(pen, [0, -44, 6], "#ffe066");
	},
];

const ghost: Painter = (pen, colour) => {
	shape(
		"M-32 40V-10C-32-34-18-46 0-46C18-46 32-34 32-10V40L21 30L11 42L0 30L-11 42L-21 30Z"
	)(pen, colour);
	fill(
		pen,
		"M-16-16A5 8 0 1 1-6-16A5 8 0 1 1-16-16ZM6-16A5 8 0 1 1 16-16A5 8 0 1 1 6-16Z",
		INK
	);
	fill(pen, "M-7 4A7 9 0 1 1 7 4A7 9 0 1 1-7 4Z", INK);
};
const bat = shape(
	"M0-8L5-18L9-8C18-24 34-26 48-20C40-12 40-2 42 8C34 0 26 2 22 12C16 4 6 6 0 18C-6 6-16 4-22 12C-26 2-34 0-42 8C-40-2-40-12-48-20C-34-26-18-24-9-8L-5-18Z",
	(pen) => {
		disc(pen, [-3, -3, 1.8], "#ffcf4d");
		disc(pen, [3, -3, 1.8], "#ffcf4d");
	}
);
const pumpkin: Painter = (pen, colour) => {
	stroke(pen, "M0-26C0-36 4-42 10-44", "#5c7a2f", 8);
	shape(
		"M0-28C14-38 46-30 46 6C46 36 22 42 0 36C-22 42-46 36-46 6C-46-30-14-38 0-28Z"
	)(pen, colour);
	stroke(
		pen,
		"M-18-24C-28-10-28 20-18 34M18-24C28-10 28 20 18 34",
		"#00000033",
		3
	);
	fill(
		pen,
		"M-26-2L-16-14L-8-2ZM26-2L16-14L8-2ZM-26 10L-16 14L-10 9L-2 14L6 9L14 14L26 10C20 26 8 30 0 30C-8 30-20 26-26 10Z",
		"#3a1503"
	);
};
const skull: Painter = (pen, colour) => {
	shape(
		"M0-46C28-46 42-28 40-4C39 10 30 16 24 18V34C24 42-24 42-24 34V18C-30 16-39 10-40-4C-42-28-28-46 0-46Z"
	)(pen, colour);
	disc(pen, [-16, -6, 10], INK);
	disc(pen, [16, -6, 10], INK);
	fill(pen, "M0 6L7 18H-7Z", INK);
	stroke(pen, "M-10 28V37M0 28V38M10 28V37", INK, 3.5);
};

/** The pictures of each effect; one that has several mixes them. */
export const PAINTERS: Readonly<Record<string, readonly Painter[]>> = {
	balloons: [balloon],
	bats: [bat],
	bubbles: [bubble],
	butterflies: [wings],
	coins: [coin],
	confetti: [strip, strip, ribbon, dot],
	crits: [words("CRITICAL HIT!!!"), words("+3 CRITS")],
	dust: [softFlake],
	embers: [glow],
	feathers: [feather],
	fireflies: [glow],
	fireworks: [glow],
	flakes: [flake, softFlake],
	gears: [gear(10), gear(14), gear(8)],
	ghosts: [ghost],
	hats,
	hearts: [heart],
	leaves,
	meteors: [streak(4)],
	money: [note],
	notes,
	petals: [petal],
	pumpkins: [pumpkin],
	rain: [streak(2.2)],
	rockets: [rocket],
	skulls: [skull],
	sparkles: [sparkle],
	storm: [streak(2.6)],
};
