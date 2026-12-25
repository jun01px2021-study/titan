// The titan.tf currencies in 3D, built in code (no model files):
//
//   credits     a struck gold coin with the titan mark embossed on its face
//   luckycoins  the same gold coin with green enamel in the field and a
//               raised gold four-leaf clover
//   gems        a round brilliant cut gem, cyan, polished facets
//   tickets     a gold ticket with wine-red enamel, a bite out of each short
//               end and the raised titan mark (coin-ticket.js)
//
// and the coinflip coin: the same gold coin with RED's bomb in red enamel
// on one face and BLU's wrench in blue enamel on the other.
//
// The coins are one solid lathed body (coin-body.js: thick reeded edge,
// raised rim, polished channel) with a face on each side, the mark struck
// into it from a height map drawn at run time (coin-face.js). The coins are lit by a dark
// studio, the gem by a bright room, and all of them by a warm key light and
// a sweep light that slides across the metal and the facets.
//
// One CoinStage (one WebGL context) draws every live currency on a page:
// each one is a 2D canvas the stage copies its frame into. The same scene
// makes the still and sprite-sheet pictures (apps/web/scripts/coin/render-coin.ts),
// so the small icons match the live ones.
import {
	ACESFilmicToneMapping,
	CircleGeometry,
	DirectionalLight,
	Group,
	Mesh,
	MeshPhysicalMaterial,
	PerspectiveCamera,
	PMREMGenerator,
	Scene,
	SRGBColorSpace,
	WebGLRenderer,
} from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

import { bodyGeometry, COIN, FACE_Y, studioEnvironment } from "./coin-body.js";
import { drawClover } from "./coin-clover.js";
import {
	ENAMEL,
	faceMaterialSteps,
	finish,
	GOLD,
	goldLook,
	TEAM_ENAMEL,
} from "./coin-face.js";
import { buildGem, GEM_FACETS } from "./coin-gem.js";
import { drawLogo } from "./coin-logo.js";
import { drawTeamMark } from "./coin-teams.js";
import { ticketSteps } from "./coin-ticket.js";

export { drawClover } from "./coin-clover.js";
export { ENAMEL, GOLD, TEAM_ENAMEL } from "./coin-face.js";
export { buildGem, GEM, GEM_FACETS } from "./coin-gem.js";
export { buildTicket, TICKET_ENAMEL } from "./coin-ticket.js";

/** The currencies the stage can draw. */
export const KINDS = ["credits", "luckycoins", "gems", "tickets"];

/** The coinflip coin, which the stage draws too (it is not a currency). */
export const FLIP = "flip";

/** Rest pose: a three-quarter view that shows the edge's thickness. */
export const REST_YAW = -0.42;
export const REST_TILT = 0.16;

/** The gem rests tipped towards the viewer so the table shows. */
const GEM_TILT = 0.34;

/** Per kind: the rest pose and how far one sprite loop turns. */
export const POSES = {
	credits: { span: Math.PI * 2, tilt: REST_TILT, yaw: REST_YAW },
	flip: { span: Math.PI * 2, tilt: REST_TILT, yaw: REST_YAW },
	gems: { span: (Math.PI * 2 * 2) / GEM_FACETS, tilt: GEM_TILT, yaw: 0.12 },
	luckycoins: { span: Math.PI * 2, tilt: REST_TILT, yaw: REST_YAW },
	tickets: { span: Math.PI * 2, tilt: REST_TILT, yaw: REST_YAW },
};

/**
 * The coinflip coin's body: a wider face than the currencies', so the team
 * marks are as large as the coin allows, and a narrow channel round it.
 */
const FLIP_SHAPE = { ...COIN, beadR: 0.85, faceR: 0.82, rimR: 0.91 };

/**
 * How much of the face a team's mark fills, and how much bolder it is
 * struck than the sign paints it (in the mark's units): RED's bomb is fine
 * line work, which a coin this small would lose.
 */
const TEAM_FILL = 0.88;
const TEAM_BOLD = { blu: 0, red: 8 };

/**
 * A coin as a group facing +Z (turn it with rotation.y): the solid body
 * (`shape`, else the currencies' COIN) with `frontMat` on the face towards
 * the viewer and `backMat` behind.
 */
function assemble(frontMat, backMat, gold, shape = COIN) {
	const body = new Mesh(
		bodyGeometry(shape),
		new MeshPhysicalMaterial({
			...gold,
			roughness: GOLD.rimRoughness,
			vertexColors: true,
		})
	);
	const faceGeo = new CircleGeometry(shape.faceR + 0.002, 128);
	const front = new Mesh(faceGeo, frontMat);
	front.rotation.x = -Math.PI / 2;
	front.position.y = FACE_Y;
	const back = new Mesh(faceGeo, backMat);
	back.rotation.x = Math.PI / 2;
	back.rotation.z = Math.PI;
	back.position.y = -FACE_Y;
	const disc = new Group();
	disc.add(body, front, back);
	// Lay the coin on its edge, faces towards +Z / -Z.
	disc.rotation.x = Math.PI / 2;
	const coin = new Group();
	coin.add(disc);
	coin.userData.back = back;
	return coin;
}

/** A coin with the same face on both sides, built in steps. */
function* coinOfSteps(mapSize, drawMark, enamel, studio) {
	const gold = goldLook(studio);
	const face = yield* faceMaterialSteps(mapSize, drawMark, enamel, gold);
	return assemble(face, face, gold);
}

function creditsSteps(mapSize, studio) {
	return coinOfSteps(
		mapSize,
		(ctx, size, grow) => drawLogo(ctx, size, 1.2, grow),
		null,
		studio
	);
}

/** The credits coin as a group facing +Z (turn it with rotation.y). */
export function buildCoin(mapSize = 512, studio = null) {
	return finish(creditsSteps(mapSize, studio));
}

function luckySteps(mapSize, studio) {
	return coinOfSteps(
		mapSize,
		(ctx, size, grow) => drawClover(ctx, size, 0.66, grow),
		ENAMEL,
		studio
	);
}

/** The lucky coin: gold rim, green enamel field, raised gold clover. */
export function buildLuckyCoin(mapSize = 512, studio = null) {
	return finish(luckySteps(mapSize, studio));
}

function* flipSteps(mapSize, studio) {
	const gold = goldLook(studio);
	const face = (team) =>
		faceMaterialSteps(
			mapSize,
			(ctx, size, grow) =>
				drawTeamMark(ctx, size, team, TEAM_FILL, TEAM_BOLD[team] + grow * 0.5),
			TEAM_ENAMEL[team],
			gold
		);
	const red = yield* face("red");
	const blu = yield* face("blu");
	return assemble(red, blu, gold, FLIP_SHAPE);
}

/**
 * The coinflip coin: RED's bomb on red enamel on the face towards the
 * viewer, BLU's wrench on blue enamel behind.
 */
export function buildFlipCoin(mapSize = 512, studio = null) {
	return finish(flipSteps(mapSize, studio));
}

/** Builds `kind` in steps. */
function* kindSteps(kind, mapSize, studio) {
	if (kind === "gems") {
		return buildGem();
	}
	if (kind === "tickets") {
		return yield* ticketSteps(mapSize, studio);
	}
	if (kind === FLIP) {
		return yield* flipSteps(mapSize, studio);
	}
	if (kind === "luckycoins") {
		return yield* luckySteps(mapSize, studio);
	}
	return yield* creditsSteps(mapSize, studio);
}

/** `kind`, or the credits coin for one the stage does not know. */
const known = (kind) =>
	KINDS.includes(kind) || kind === FLIP ? kind : "credits";

/**
 * One WebGL context that draws the currencies and the coinflip coin. `use`
 * picks one (`kind: null` starts with none), `pose` turns it (`toss` flips the coinflip coin), `draw`
 * renders and copies the frame into a 2D canvas of any size.
 */
export class CoinStage {
	constructor({ mapSize = 512, preserve = false, kind = "credits" } = {}) {
		this.canvas = document.createElement("canvas");
		this.renderer = new WebGLRenderer({
			alpha: true,
			antialias: true,
			canvas: this.canvas,
			powerPreference: "low-power",
			premultipliedAlpha: true,
			preserveDrawingBuffer: preserve,
		});
		this.renderer.setClearColor(0x00_00_00, 0);
		this.renderer.outputColorSpace = SRGBColorSpace;
		this.renderer.toneMapping = ACESFilmicToneMapping;
		this.renderer.toneMappingExposure = 1.15;
		this.scene = new Scene();
		const pmrem = new PMREMGenerator(this.renderer);
		this.envMap = pmrem.fromScene(new RoomEnvironment(), 0.03).texture;
		pmrem.dispose();
		this.studio = studioEnvironment(this.renderer);
		this.scene.environment = this.envMap;
		this.scene.environmentIntensity = 1.25;
		this.camera = new PerspectiveCamera(24, 1, 0.1, 20);
		this.camera.position.set(0, 0, 5.15);
		const key = new DirectionalLight(0xff_f1_d6, 2.2);
		key.position.set(-2.5, 3, 4);
		const fill = new DirectionalLight(0xff_d0_8a, 0.6);
		fill.position.set(3, -1.5, 2);
		this.sweep = new DirectionalLight(0xff_ff_ff, 0);
		this.sweep.position.set(0, 0, 4);
		this.scene.add(key, fill, this.sweep);
		this.mapSize = mapSize;
		this.models = {};
		this.kind = "";
		this.size = 0;
		if (kind) {
			this.use(kind);
		}
	}

	/**
	 * Builds `kind` in short steps without showing it: run them in idle time
	 * and `use` has nothing left to make.
	 */
	*build(kind) {
		const next = known(kind);
		if (this.models[next]) {
			return;
		}
		const model = yield* kindSteps(next, this.mapSize, this.studio);
		// A material's own envMapIntensity only counts with its own envMap
		// (the scene's environment uses scene.environmentIntensity).
		model.traverse((o) => {
			const mat = o.isMesh ? o.material : null;
			if (mat && !mat.envMap && mat.envMapIntensity !== 1) {
				o.material.envMap = this.envMap;
			}
		});
		model.visible = false;
		this.models[next] = model;
		this.scene.add(model);
	}

	/** Compiles the shaders of the built `kind`, off the main thread if it can. */
	async warm(kind) {
		await this.renderer.compileAsync(
			this.models[known(kind)],
			this.camera,
			this.scene
		);
	}

	/** Shows `kind` (built the first time it is used). */
	use(kind) {
		const next = known(kind);
		if (next === this.kind) {
			return;
		}
		if (!this.models[next]) {
			finish(this.build(next));
		}
		for (const [name, model] of Object.entries(this.models)) {
			model.visible = name === next;
		}
		this.kind = next;
		this.coin = this.models[next];
	}

	/**
	 * Poses the current currency: `yaw` turns it about its upright axis
	 * (radians), `sweep` (0..1) runs the sweep light across the face once.
	 */
	pose(yaw, sweep = -1, tilt = POSES[this.kind].tilt) {
		this.coin.rotation.set(tilt, yaw, 0);
		this.turnBack(Math.PI);
		this.light(sweep);
	}

	/**
	 * Poses the coinflip coin in a toss: `flip` radians head over heels (0
	 * shows RED, a half turn BLU), leaning `yaw` to the side. BLU's face is
	 * turned round first, so it reads upright after the half flip; `pose`
	 * turns it back for the upright spin.
	 */
	toss(flip, yaw = 0, sweep = -1) {
		this.coin.rotation.set(flip, yaw, 0);
		this.turnBack(0);
		this.light(sweep);
	}

	/** Turns the face behind in its own plane (the coinflip coin only). */
	turnBack(angle) {
		const { back } = this.coin.userData;
		if (back && this.kind === FLIP) {
			back.rotation.z = angle;
		}
	}

	/** Runs the sweep light across the face: `sweep` 0..1, else off. */
	light(sweep) {
		if (sweep >= 0 && sweep <= 1) {
			const s = sweep * 2 - 1;
			this.sweep.position.set(s * 5, 1.2 - s * 1.5, 3);
			this.sweep.intensity = 3.2 * Math.sin(sweep * Math.PI);
		} else {
			this.sweep.intensity = 0;
		}
	}

	/** Poses the current currency `angle` radians past its rest pose. */
	turn(angle, sweep = -1) {
		this.pose(POSES[this.kind].yaw + angle, sweep);
	}

	/** Makes the WebGL canvas `px` square: room for the largest frame. */
	fit(px) {
		if (px !== this.size) {
			this.renderer.setPixelRatio(1);
			this.renderer.setSize(px, px, false);
			this.size = px;
		}
	}

	/** Renders a `px` square frame; returns the WebGL canvas. */
	render(px) {
		this.fit(px);
		this.renderCorner(px);
		return this.canvas;
	}

	/** Renders a `px` square frame into the canvas's bottom-left corner. */
	renderCorner(px) {
		this.renderer.setViewport(0, 0, px, px);
		this.renderer.setScissor(0, 0, px, px);
		this.renderer.setScissorTest(true);
		this.renderer.render(this.scene, this.camera);
	}

	/**
	 * Renders and copies the frame into a 2D canvas context. A small frame
	 * after a large one keeps the canvas: a new size is a new buffer.
	 */
	draw(ctx, px) {
		if (px > this.size) {
			this.fit(px);
		}
		this.renderCorner(px);
		this.copy(ctx, px);
	}

	/** Copies the last drawn frame (`px` square) into another context. */
	copy(ctx, px) {
		ctx.clearRect(0, 0, px, px);
		// GL counts from the bottom-left corner.
		ctx.drawImage(this.canvas, 0, this.size - px, px, px, 0, 0, px, px);
	}

	dispose() {
		for (const model of Object.values(this.models)) {
			model.traverse((o) => {
				if (o.isMesh) {
					o.geometry.dispose();
					for (const key of ["map", "normalMap", "roughnessMap"]) {
						o.material[key]?.dispose();
					}
					o.material.dispose();
				}
			});
		}
		this.envMap.dispose();
		this.studio.dispose();
		this.renderer.dispose();
		this.renderer.forceContextLoss();
	}
}

/** A 2D canvas of `px` square, drawn 4x larger and halved down for clean edges. */
function supersampled(stage, px) {
	let size = px * 4;
	let src = document.createElement("canvas");
	src.width = size;
	src.height = size;
	stage.draw(src.getContext("2d"), size);
	while (size > px) {
		const next = Math.max(px, size / 2);
		const dst = document.createElement("canvas");
		dst.width = next;
		dst.height = next;
		const ctx = dst.getContext("2d");
		ctx.imageSmoothingQuality = "high";
		ctx.drawImage(src, 0, 0, next, next);
		src = dst;
		size = next;
	}
	return src;
}

/** The still picture of the current currency (the inline icon), `px` square. */
export function renderStill(
	stage,
	px,
	yaw = POSES[stage.kind].yaw,
	sweep = 0.38
) {
	stage.pose(yaw, sweep);
	return supersampled(stage, px);
}

/**
 * A face of the coinflip coin seen straight on (`team` "red" or "blu"),
 * `px` square and cut to the coin's own edge: the picture on the coin's
 * faces where it is not drawn live.
 */
export function renderFace(stage, px, team, sweep = -1) {
	stage.use(FLIP);
	stage.pose(team === "blu" ? Math.PI : 0, sweep, 0);
	const big = supersampled(stage, px * 2);
	const { data, width } = big.getContext("2d").getImageData(0, px, px * 2, 1);
	let left = 0;
	while (left < width && data[left * 4 + 3] < 128) {
		left += 1;
	}
	const span = width - left * 2;
	const out = document.createElement("canvas");
	out.width = px;
	out.height = px;
	const ctx = out.getContext("2d");
	ctx.imageSmoothingQuality = "high";
	ctx.drawImage(big, left, left, span, span, 0, 0, px, px);
	return out;
}

/**
 * One sprite loop of the current currency as a horizontal strip of `frames`
 * square frames of `px`, starting at the rest pose and ending one frame
 * before it comes round again (the small icons' CSS spin). Coins make a
 * full turn; the gem turns two facets, which looks the same and stays
 * smooth.
 */
export function renderSpinStrip(stage, px, frames) {
	const { span, yaw } = POSES[stage.kind];
	const strip = document.createElement("canvas");
	strip.width = px * frames;
	strip.height = px;
	const ctx = strip.getContext("2d");
	for (let i = 0; i < frames; i += 1) {
		const t = i / frames;
		stage.pose(yaw + t * span, t);
		ctx.drawImage(supersampled(stage, px), i * px, 0);
	}
	return strip;
}
