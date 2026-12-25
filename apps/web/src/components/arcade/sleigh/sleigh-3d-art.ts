/**
 * Smissmas Sleigh Run in 3D: the pictures drawn in code, each once: the night
 * sky, the light over a chimney, the signs in the lights and the ring where a
 * present lands.
 */
import type * as Three from "three";

type Kit = typeof Three;
type Paint = CanvasRenderingContext2D;

function picture(
	wide: number,
	high: number,
	draw: (paint: Paint) => void
): HTMLCanvasElement {
	const canvas = document.createElement("canvas");
	canvas.width = wide;
	canvas.height = high;
	const paint = canvas.getContext("2d");
	if (paint) {
		draw(paint);
	}
	return canvas;
}

function drawn(
	THREE: Kit,
	wide: number,
	high: number,
	draw: (paint: Paint) => void
): Three.CanvasTexture {
	const texture = new THREE.CanvasTexture(picture(wide, high, draw));
	texture.colorSpace = THREE.SRGBColorSpace;
	return texture;
}

/** The same numbers every time, so the sky does not jump between two runs. */
export function hash(a: number, b = 0): number {
	const x = Math.sin(a * 127.1 + b * 311.7) * 43_758.5453;
	return x - Math.floor(x);
}

/** The colours of the night; the fog has the sky's colour at the horizon. */
export const NIGHT = {
	fog: 0x2b_37_6b,
	high: "#070b24",
	low: "#3a4a86",
	middle: "#141c49",
} as const;

function stars(paint: Paint, wide: number, high: number) {
	for (let i = 0; i < 420; i += 1) {
		const y = hash(i, 2) ** 1.4 * high * 0.46;
		const size = 0.5 + hash(i, 3) ** 6 * 1.8;
		paint.globalAlpha = 0.25 + hash(i, 4) * 0.7;
		paint.fillStyle = hash(i, 5) > 0.8 ? "#ffe6bd" : "#e6eeff";
		paint.beginPath();
		paint.arc(hash(i, 1) * wide, y, size, 0, Math.PI * 2);
		paint.fill();
	}
	paint.globalAlpha = 1;
}

/** Curtains of green and violet light. */
function aurora(paint: Paint, wide: number, high: number) {
	paint.globalCompositeOperation = "lighter";
	for (let band = 0; band < 3; band += 1) {
		const colour = ["70 255 190", "90 190 255", "190 110 255"][band];
		for (let i = 0; i < 260; i += 1) {
			const x = (i / 260) * wide;
			// Whole waves only: the picture goes all round.
			const round = (i / 260) * Math.PI * 2;
			const wave =
				Math.sin(round * 5 + band * 2) * 0.045 +
				Math.sin(round * 2 + band) * 0.035;
			const top = high * (0.3 + band * 0.03 + wave * 0.6);
			const tall = high * (0.13 + hash(i, band) * 0.06);
			const strong = 0.1 + 0.08 * Math.sin(round * 4 + band * 1.7);
			const fall = paint.createLinearGradient(0, top, 0, top + tall);
			fall.addColorStop(0, `rgb(${colour} / 0)`);
			fall.addColorStop(0.65, `rgb(${colour} / ${Math.max(0.01, strong)})`);
			fall.addColorStop(1, `rgb(${colour} / 0)`);
			paint.fillStyle = fall;
			paint.fillRect(x, top, wide / 260 + 1, tall);
		}
	}
	paint.globalCompositeOperation = "source-over";
}

function moon(paint: Paint, x: number, y: number, size: number) {
	const glow = paint.createRadialGradient(x, y, size * 0.6, x, y, size * 5);
	glow.addColorStop(0, "rgb(214 226 255 / 0.55)");
	glow.addColorStop(0.3, "rgb(150 176 255 / 0.16)");
	glow.addColorStop(1, "rgb(150 176 255 / 0)");
	paint.fillStyle = glow;
	paint.fillRect(x - size * 5, y - size * 5, size * 10, size * 10);
	paint.fillStyle = "#f4f1e2";
	paint.beginPath();
	paint.arc(x, y, size, 0, Math.PI * 2);
	paint.fill();
	paint.fillStyle = "rgb(190 190 200 / 0.45)";
	for (const [dx, dy, r] of [
		[-0.3, -0.2, 0.24],
		[0.32, 0.25, 0.18],
		[0.1, -0.45, 0.12],
		[-0.25, 0.42, 0.14],
	] as const) {
		paint.beginPath();
		paint.arc(x + dx * size, y + dy * size, r * size, 0, Math.PI * 2);
		paint.fill();
	}
}

function mountains(paint: Paint, wide: number, high: number) {
	for (const [layer, colour, up, step] of [
		[0, "#32427f", 0.07, 30],
		[1, "#28366c", 0.036, 19],
	] as const) {
		paint.fillStyle = colour;
		paint.beginPath();
		paint.moveTo(0, high);
		const count = Math.round(wide / step);
		for (let i = 0; i <= count; i += 1) {
			// The last peak meets the first one: the picture goes all round.
			const peak = hash(i % count, 11 + layer);
			const y = high * (0.505 - up * (i % 2 ? peak : peak * 0.35));
			paint.lineTo((i / count) * wide, y);
		}
		paint.lineTo(wide, high);
		paint.fill();
	}
}

/** The night all round: stars, a moon ahead, northern lights, mountains. */
export function skyPicture(THREE: Kit): Three.Texture {
	return drawn(THREE, 2048, 1024, (paint) => {
		const fall = paint.createLinearGradient(0, 0, 0, 1024);
		fall.addColorStop(0, NIGHT.high);
		fall.addColorStop(0.3, NIGHT.middle);
		fall.addColorStop(0.5, NIGHT.low);
		fall.addColorStop(1, NIGHT.low);
		paint.fillStyle = fall;
		paint.fillRect(0, 0, 2048, 1024);
		stars(paint, 2048, 1024);
		aurora(paint, 2048, 1024);
		moon(paint, 1024 + 116, 460, 24);
		mountains(paint, 2048, 1024);
	});
}

/** Snow with drifts in it, so the ground shows how fast it goes by. */
export function snowPicture(THREE: Kit): Three.Texture {
	const texture = drawn(THREE, 256, 256, (paint) => {
		paint.fillStyle = "#c4cdf0";
		paint.fillRect(0, 0, 256, 256);
		for (let i = 0; i < 90; i += 1) {
			const x = hash(i, 31) * 256;
			const y = hash(i, 32) * 256;
			const wide = 14 + hash(i, 33) * 40;
			paint.fillStyle =
				i % 2 ? "rgb(240 244 255 / 0.2)" : "rgb(96 108 176 / 0.16)";
			for (const dx of [-256, 0, 256]) {
				for (const dy of [-256, 0, 256]) {
					paint.beginPath();
					paint.ellipse(x + dx, y + dy, wide, wide * 0.4, 0.3, 0, Math.PI * 2);
					paint.fill();
				}
			}
		}
	});
	texture.wrapS = THREE.RepeatWrapping;
	texture.wrapT = THREE.RepeatWrapping;
	return texture;
}

/** A shaft of light that is strong at its foot. */
export function beamPicture(THREE: Kit): Three.Texture {
	return drawn(THREE, 64, 128, (paint) => {
		for (let x = 0; x < 64; x += 1) {
			const across = 1 - Math.abs(x - 31.5) / 32;
			const fall = paint.createLinearGradient(0, 0, 0, 128);
			fall.addColorStop(0, "rgb(255 255 255 / 0)");
			fall.addColorStop(1, `rgb(255 255 255 / ${across ** 1.6})`);
			paint.fillStyle = fall;
			paint.fillRect(x, 0, 1, 128);
		}
	});
}

/** A ring with a dot in it: where a present thrown now comes down. */
export function ringPicture(THREE: Kit): Three.Texture {
	return drawn(THREE, 128, 128, (paint) => {
		paint.strokeStyle = "#fff";
		paint.lineWidth = 11;
		paint.beginPath();
		paint.arc(64, 64, 52, 0, Math.PI * 2);
		paint.stroke();
		paint.lineWidth = 5;
		paint.globalAlpha = 0.65;
		paint.beginPath();
		paint.arc(64, 64, 24, 0, Math.PI * 2);
		paint.stroke();
		paint.globalAlpha = 1;
		paint.fillStyle = "#fff";
		paint.beginPath();
		paint.arc(64, 64, 8, 0, Math.PI * 2);
		paint.fill();
	});
}

/** A ring of dashes that closes in: a rocket comes here. */
export function warningPicture(THREE: Kit): Three.Texture {
	return drawn(THREE, 128, 128, (paint) => {
		paint.strokeStyle = "#fff";
		paint.lineWidth = 12;
		for (let i = 0; i < 4; i += 1) {
			const from = (i / 4) * Math.PI * 2 + 0.25;
			paint.beginPath();
			paint.arc(64, 64, 50, from, from + 1.07);
			paint.stroke();
		}
		paint.lineWidth = 9;
		paint.beginPath();
		paint.moveTo(64, 36);
		paint.lineTo(64, 70);
		paint.moveTo(64, 84);
		paint.lineTo(64, 92);
		paint.stroke();
	});
}

/** A thin bubble, bright at its edge. */
export function bubblePicture(THREE: Kit): Three.Texture {
	return drawn(THREE, 128, 128, (paint) => {
		const fall = paint.createRadialGradient(64, 64, 20, 64, 64, 63);
		fall.addColorStop(0, "rgb(255 255 255 / 0.05)");
		fall.addColorStop(0.72, "rgb(255 255 255 / 0.16)");
		fall.addColorStop(0.93, "rgb(255 255 255 / 0.95)");
		fall.addColorStop(1, "rgb(255 255 255 / 0)");
		paint.fillStyle = fall;
		paint.fillRect(0, 0, 128, 128);
		paint.strokeStyle = "rgb(255 255 255 / 0.85)";
		paint.lineCap = "round";
		paint.lineWidth = 6;
		paint.beginPath();
		paint.arc(64, 64, 45, Math.PI * 1.08, Math.PI * 1.42);
		paint.stroke();
	});
}

export type SignKind = "boost" | "coal" | "present" | "shield" | "star";

const star = (paint: Paint, size: number) => {
	paint.beginPath();
	for (let i = 0; i < 10; i += 1) {
		const far = i % 2 ? size * 0.44 : size;
		const turn = (i / 10) * Math.PI * 2 - Math.PI / 2;
		paint.lineTo(64 + Math.cos(turn) * far, 66 + Math.sin(turn) * far);
	}
	paint.closePath();
};

const SIGNS: Readonly<Record<SignKind, (paint: Paint) => void>> = {
	boost(paint) {
		paint.fillStyle = "#ffffff";
		paint.beginPath();
		for (const [x, y] of [
			[74, 14],
			[34, 72],
			[60, 72],
			[50, 114],
			[94, 52],
			[67, 52],
		] as const) {
			paint.lineTo(x, y);
		}
		paint.closePath();
		paint.fill();
	},
	coal(paint) {
		paint.fillStyle = "#15131a";
		paint.strokeStyle = "#ffd9d2";
		paint.lineJoin = "round";
		paint.lineWidth = 7;
		paint.beginPath();
		for (const [x, y] of [
			[30, 44],
			[62, 24],
			[96, 38],
			[106, 76],
			[80, 104],
			[38, 100],
			[20, 72],
		] as const) {
			paint.lineTo(x, y);
		}
		paint.closePath();
		paint.fill();
		paint.stroke();
		paint.strokeStyle = "rgb(255 217 210 / 0.55)";
		paint.lineWidth = 4;
		paint.beginPath();
		paint.moveTo(30, 44);
		paint.lineTo(60, 60);
		paint.lineTo(96, 38);
		paint.moveTo(60, 60);
		paint.lineTo(56, 101);
		paint.stroke();
	},
	present(paint) {
		paint.fillStyle = "#e23b34";
		paint.fillRect(24, 54, 80, 54);
		paint.fillStyle = "#ff5a4e";
		paint.fillRect(18, 38, 92, 22);
		paint.fillStyle = "#ffd35c";
		paint.fillRect(56, 38, 16, 70);
		paint.strokeStyle = "#ffd35c";
		paint.lineWidth = 9;
		paint.beginPath();
		paint.ellipse(47, 27, 16, 9, 0.5, 0, Math.PI * 2);
		paint.stroke();
		paint.beginPath();
		paint.ellipse(81, 27, 16, 9, -0.5, 0, Math.PI * 2);
		paint.stroke();
	},
	shield(paint) {
		paint.fillStyle = "#ffffff";
		paint.beginPath();
		paint.moveTo(64, 16);
		paint.quadraticCurveTo(86, 32, 104, 32);
		paint.quadraticCurveTo(106, 88, 64, 112);
		paint.quadraticCurveTo(22, 88, 24, 32);
		paint.quadraticCurveTo(42, 32, 64, 16);
		paint.fill();
	},
	star(paint) {
		paint.fillStyle = "#fff7d6";
		star(paint, 54);
		paint.fill();
	},
};

/** The same sign for the flat view (sleigh-flat.ts). */
export const signCanvas = (kind: SignKind): HTMLCanvasElement =>
	picture(128, 128, SIGNS[kind]);

export const signPicture = (THREE: Kit, kind: SignKind): Three.Texture =>
	drawn(THREE, 128, 128, SIGNS[kind]);
