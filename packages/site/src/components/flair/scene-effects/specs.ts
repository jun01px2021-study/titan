// How each moving effect (#1835) looks and moves. The numbers are for a wide
// screen with every slider in the middle.

/** How the pictures of an effect move. */
export type Move =
	/** Across the scene, in the direction the member set. */
	| "flow"
	/** Around where they are, wherever they like. */
	| "hover"
	/** On the spot. */
	| "turn";

export interface EffectSpec {
	/** Points where it goes: rain, a rocket. */
	aligned?: true;
	alpha: number;
	/** Its own colours; `day` where they would not show on a light scene. */
	colours: readonly string[];
	/** How many there are on a wide screen. */
	count: number;
	day?: readonly string[];
	/** Wing beats a second. */
	flap?: number;
	/** The sky lights up now and then. */
	flash?: true;
	move: Move;
	/** Width of the nearest one in pixels. */
	size: number;
	/** Pixels a second for the nearest one. */
	speed: number;
	/** Turns a second at most. */
	spin?: number;
	/** How far it swings to the side, in pixels. */
	sway?: number;
	/** How far it leans over while it swings, in turns. */
	tilt?: number;
	/** Turns over like a falling leaf, times a second. */
	tumble?: number;
	/** Comes and goes, times a second. */
	twinkle?: number;
}

const BRIGHT = [
	"#ff5c5c",
	"#ffb84d",
	"#ffe45c",
	"#5fd97a",
	"#54b8ff",
	"#b98bff",
];

export const EFFECT_SPECS: Readonly<Record<string, EffectSpec>> = {
	balloons: {
		alpha: 0.95,
		colours: BRIGHT,
		count: 18,
		move: "flow",
		size: 74,
		speed: 46,
		sway: 18,
		tilt: 0.02,
	},
	bats: {
		alpha: 0.95,
		colours: ["#2a2333", "#3a3046"],
		count: 28,
		flap: 3.2,
		move: "flow",
		size: 66,
		speed: 130,
		sway: 46,
	},
	bubbles: {
		alpha: 0.9,
		colours: ["#bfeaff", "#d8ccff", "#ffd3ec"],
		count: 40,
		day: ["#3f9fd0", "#7d6bd0", "#cf6aa6"],
		move: "flow",
		size: 44,
		speed: 52,
		sway: 22,
	},
	butterflies: {
		alpha: 0.95,
		colours: ["#ff9f43", "#54a8ff", "#ff7eb6", "#ffe066"],
		count: 24,
		flap: 2.2,
		move: "flow",
		size: 54,
		speed: 60,
		sway: 60,
		tilt: 0.08,
	},
	coins: {
		alpha: 1,
		colours: ["#f5c542", "#e8a92c"],
		count: 48,
		move: "flow",
		size: 36,
		speed: 170,
		spin: 0.1,
		tumble: 1.1,
	},
	confetti: {
		alpha: 1,
		colours: BRIGHT,
		count: 190,
		move: "flow",
		size: 21,
		speed: 120,
		spin: 0.5,
		sway: 26,
		tumble: 1.3,
	},
	crits: {
		alpha: 1,
		colours: ["#ffe100", "#7dff5a"],
		count: 12,
		move: "flow",
		size: 150,
		speed: 46,
		twinkle: 0.22,
	},
	dust: {
		alpha: 0.75,
		colours: ["#ffe9c2", "#ffffff"],
		count: 150,
		day: ["#a8823f", "#8c7a55"],
		move: "flow",
		size: 15,
		speed: 16,
		sway: 24,
		twinkle: 0.18,
	},
	embers: {
		alpha: 1,
		colours: ["#ff8a2b", "#ffb347", "#ff5a1f"],
		count: 130,
		move: "flow",
		size: 20,
		speed: 90,
		sway: 30,
		twinkle: 0.8,
	},
	feathers: {
		alpha: 0.95,
		colours: ["#ffffff", "#e6ecf5", "#cfd8e6"],
		count: 34,
		move: "flow",
		size: 48,
		speed: 42,
		sway: 70,
		tilt: 0.16,
	},
	fireflies: {
		alpha: 1,
		colours: ["#e8ff6b", "#b8ff5c"],
		count: 60,
		day: ["#d7a800", "#9ab800"],
		move: "hover",
		size: 30,
		speed: 26,
		twinkle: 0.35,
	},
	flakes: {
		alpha: 0.95,
		colours: ["#ffffff", "#dff1ff"],
		count: 120,
		day: ["#6fa9d6", "#8fbfe3"],
		move: "flow",
		size: 28,
		speed: 58,
		spin: 0.08,
		sway: 28,
	},
	gears: {
		alpha: 0.6,
		colours: ["#b88a4a", "#8f9aa6", "#a3673c"],
		count: 14,
		move: "turn",
		size: 190,
		speed: 0,
		spin: 0.05,
	},
	ghosts: {
		alpha: 0.85,
		colours: ["#f3f6ff", "#dfe8ff"],
		count: 14,
		day: ["#cfd8f5", "#ffffff"],
		move: "flow",
		size: 68,
		speed: 36,
		sway: 34,
		tilt: 0.03,
		twinkle: 0.14,
	},
	hats: {
		alpha: 1,
		colours: ["#2d2a33"],
		count: 30,
		move: "flow",
		size: 58,
		speed: 80,
		spin: 0.12,
		sway: 20,
	},
	hearts: {
		alpha: 0.95,
		colours: ["#ff5c8a", "#ff8fb0", "#e83e6b"],
		count: 48,
		move: "flow",
		size: 34,
		speed: 50,
		sway: 26,
		tilt: 0.05,
	},
	leaves: {
		alpha: 1,
		colours: ["#d9812e", "#b8452a", "#e0b03a", "#7f8f3a"],
		count: 70,
		move: "flow",
		size: 36,
		speed: 66,
		spin: 0.18,
		sway: 54,
		tumble: 0.35,
	},
	meteors: {
		aligned: true,
		alpha: 1,
		colours: ["#ffffff", "#cfe6ff"],
		count: 9,
		day: ["#e89a1c", "#ffffff"],
		move: "flow",
		size: 190,
		speed: 620,
		twinkle: 0.25,
	},
	money: {
		alpha: 1,
		colours: ["#5f9e58", "#4f8a4b", "#76b36c"],
		count: 34,
		move: "flow",
		size: 56,
		speed: 86,
		spin: 0.14,
		sway: 40,
		tumble: 0.5,
	},
	notes: {
		alpha: 0.95,
		colours: BRIGHT,
		count: 38,
		move: "flow",
		size: 40,
		speed: 48,
		sway: 34,
		tilt: 0.05,
	},
	petals: {
		alpha: 0.95,
		colours: ["#ffb7cf", "#ffd3e0", "#ff9dbd"],
		count: 90,
		move: "flow",
		size: 24,
		speed: 56,
		spin: 0.2,
		sway: 50,
		tumble: 0.45,
	},
	pumpkins: {
		alpha: 1,
		colours: ["#f28a1c", "#e06f12"],
		count: 26,
		move: "flow",
		size: 56,
		speed: 84,
		spin: 0.14,
	},
	rain: {
		aligned: true,
		alpha: 0.75,
		colours: ["#cfe4ff", "#a9c8ee"],
		count: 230,
		day: ["#5b84ad", "#7ba0c4"],
		move: "flow",
		size: 54,
		speed: 900,
	},
	rockets: {
		aligned: true,
		alpha: 1,
		colours: ["#c0392b", "#d8d2c4", "#3f6fb5"],
		count: 14,
		move: "flow",
		size: 74,
		speed: 260,
		sway: 6,
	},
	skulls: {
		alpha: 0.95,
		colours: ["#f1ead8", "#dcd2bb"],
		count: 30,
		move: "flow",
		size: 50,
		speed: 76,
		spin: 0.12,
	},
	sparkles: {
		alpha: 1,
		colours: ["#fff3b0", "#ffffff", "#ffd86b"],
		count: 110,
		day: ["#e0a100", "#f2bd2e"],
		move: "hover",
		size: 28,
		speed: 5,
		twinkle: 0.5,
	},
	storm: {
		aligned: true,
		alpha: 0.7,
		colours: ["#c3d8f2", "#9db9dc"],
		count: 240,
		day: ["#47698c", "#6484a6"],
		flash: true,
		move: "flow",
		size: 74,
		speed: 1350,
	},
};
