/**
 * Smissmas Sleigh Run in 3D, drawn with three.js: a snowy town of TF2's own
 * houses by night. It draws the game the page plays anyway (sleigh-loop.ts)
 * and decides nothing: the rules and the server's replay know nothing of it.
 *
 * The town is sleigh-3d-town.ts, the night sleigh-3d-air.ts, the sleigh
 * sleigh-3d-sleigh.ts, what is on the way sleigh-3d-things.ts.
 *
 * No React here: use-sleigh-stage.ts owns the canvas and calls this.
 */
import { TREE_Z } from "@hype/contracts/sleigh-engine";
import type { SleighEvent, SleighGame } from "@hype/contracts/sleigh-state";
import {
	createRobotKit,
	createWarmUp,
	DEFAULT_ASSET_BASE,
	loadStageKit,
} from "@hype/tf-stage";

import { createDefenceFx } from "../farm/defence/defence-3d-fx";
import { createShapeStock } from "../farm/defence/defence-3d-shapes";
import { createFarmModels } from "../farm/farm-3d-models";
import { createAir } from "./sleigh-3d-air";
import { createSleighBody } from "./sleigh-3d-sleigh";
import { GROUND, THIEF_GIBS, TREE } from "./sleigh-3d-spec";
import { createThings } from "./sleigh-3d-things";
import { createTown } from "./sleigh-3d-town";
import type { SleighPainter, SleighShot } from "./sleigh-painter";

const SHARP = { desk: 1.75, phone: 1.5 } as const;
/** Frames measured before the picture is made lighter, and the pace (ms a
 * frame) that is too slow. */
const MEASURED = 45;
const SLOW_MS = 30;
/** The least sharp picture. Still slow with it: the night closes in, and the
 * town that is drawn gets shorter, down to this part of it. */
const LEAST_SHARP = 0.8;
const NEARER = 0.78;
const NEAREST = 0.58;
/** One long wait (something loads) counts as this much: it is not the pace. */
const HITCH_MS = 100;
/** Pieces and scrap bounce where the farm's floor would be: far below here. */
const DEEP = 30;

export async function createSleighWorld(
	canvas: HTMLCanvasElement,
	options: { base?: string; phone: boolean; reducedMotion: boolean }
): Promise<SleighPainter> {
	const kit = await loadStageKit();
	const { THREE } = kit;
	const base = options.base ?? DEFAULT_ASSET_BASE;
	const { phone, reducedMotion: still } = options;
	const far = phone ? 170 : 225;

	const renderer = new THREE.WebGLRenderer({
		antialias: true,
		canvas,
		powerPreference: phone ? "default" : "high-performance",
	});
	renderer.outputColorSpace = THREE.SRGBColorSpace;
	renderer.toneMapping = THREE.NeutralToneMapping;
	const scene = new THREE.Scene();
	const camera = new THREE.PerspectiveCamera(60, 1, 0.5, 1200);
	const models = createFarmModels(kit, base);
	const stock = createShapeStock(kit, models);
	const robots = createRobotKit(kit, base, (url) => models.load(url));
	const air = createAir(THREE, scene, { calm: still, phone });
	const deep = new THREE.Group();
	deep.position.y = -DEEP;
	scene.add(deep);
	const lifted = new THREE.Vector3(0, DEEP, 0);
	const fx = createDefenceFx(kit, deep, stock, {
		calm: phone || still,
		shadows: false,
	});
	const warmUp = createWarmUp(THREE, renderer, scene, camera);

	const parts: { dispose: () => void }[] = [];
	function dispose() {
		warmUp.dispose();
		for (const part of parts) {
			part.dispose();
		}
		fx.dispose();
		air.dispose();
		robots.dispose();
		stock.dispose();
		models.dispose();
		renderer.dispose();
		if (!canvas.isConnected) {
			renderer.forceContextLoss();
		}
	}
	const keep = <T extends { dispose: () => void }>(part: T): T => {
		parts.push(part);
		return part;
	};

	async function build() {
		const [town, sleigh, things] = await Promise.all([
			createTown(kit, scene, stock, { far, phone }).then(keep),
			createSleighBody(kit, scene, { base, models, robots, stock }).then(keep),
			createThings(kit, scene, stock, robots, fx, {
				calm: phone || still,
				lifted,
			}).then(keep),
		]);
		await Promise.all(THIEF_GIBS.map((model) => fx.warm(model)));
		return { sleigh, things, town };
	}
	let made: Awaited<ReturnType<typeof build>>;
	try {
		made = await build();
	} catch (error) {
		dispose();
		throw error;
	}
	const { sleigh, things, town } = made;

	const size = { height: 1, width: 1 };
	let sharp = 0;
	let elapsed = 0;
	let shaking = 0;
	let laid = -1;
	const eye = { x: 0, y: 0 };
	const pace = { frames: 0, spent: 0 };
	/** How far one sees now, and how far it shall be, metres. */
	const sight = { now: far, to: far };
	const colour = {
		blue: new THREE.Color(0x6a_c0_ff),
		gold: new THREE.Color(0xff_d0_50),
		green: new THREE.Color(0x60_f0_80),
		red: new THREE.Color(0xff_50_40),
		snow: new THREE.Color(0xe0_ec_ff),
	};
	const festive = [colour.gold, colour.red, colour.green, colour.blue];

	const spot = (x: number, y: number, z: number) =>
		new THREE.Vector3(x, y, -z).add(lifted);

	function resize() {
		renderer.setPixelRatio(sharp);
		renderer.setSize(size.width, size.height, false);
		air.size(size.height * sharp);
	}

	function frame(width: number, height: number) {
		size.width = Math.max(1, width);
		size.height = Math.max(1, height);
		sharp ||= Math.min(
			window.devicePixelRatio,
			phone ? SHARP.phone : SHARP.desk
		);
		resize();
		camera.aspect = size.width / size.height;
		// A tall screen sees as much of the street as a wide one.
		camera.fov = THREE.MathUtils.clamp(74 - camera.aspect * 12, 54, 70);
		camera.updateProjectionMatrix();
	}

	/** Draws fewer pixels on a device that is slow, then less of the town. */
	function lighten(dt: number) {
		pace.frames += 1;
		pace.spent += Math.min(dt * 1000, HITCH_MS);
		if (pace.frames < MEASURED) {
			return;
		}
		const slow = pace.spent / pace.frames > SLOW_MS;
		pace.frames = 0;
		pace.spent = 0;
		if (slow && sharp > LEAST_SHARP) {
			sharp = Math.max(LEAST_SHARP, sharp * 0.82);
			resize();
		} else if (slow) {
			sight.to = Math.max(far * NEAREST, sight.to * NEARER);
		}
	}

	/** The fog moves in slowly, and what it hides is not drawn. */
	function closeIn(dt: number) {
		if (sight.now > sight.to) {
			sight.now = Math.max(sight.to, sight.now - dt * 22);
			air.reach(sight.now);
			town.reach(sight.now);
		}
	}

	function landed({ grade, item, load, x, z }: SleighEvent & { kind: "land" }) {
		const at = spot(x, item < 0 ? -1.8 : 0.5, z);
		if (grade === "miss") {
			fx.sparks(at, 8, colour.snow, 2.4);
			fx.smoke(at, 0.6, 2, 0.6);
			return;
		}
		if (grade === "wrong") {
			fx.sparks(at, 6, colour.red, 2.6);
			for (const high of [0.4, 0.9, 1.4]) {
				fx.smoke(spot(x, high, z), 0.9, 2.8, 0.7);
			}
			return;
		}
		const tint = load === "coal" ? colour.red : colour.gold;
		if (grade === "perfect") {
			fx.flash(at, 9, tint, 0.22);
			fx.sparks(at, 22, tint, 6.5);
			fx.sparks(at, 10, colour.green, 5);
			return;
		}
		fx.flash(at, 5.5, tint, 0.22);
		fx.sparks(at, 10, tint, 4);
	}

	function play(event: SleighEvent, game: SleighGame) {
		const here = spot(sleigh.at.x, sleigh.at.y + 0.6, -sleigh.at.z + 3);
		switch (event.kind) {
			case "land":
				landed(event);
				break;
			case "burst":
				fx.boom(spot(event.x, event.y, -sleigh.at.z + 2), 3.6);
				shaking = Math.max(shaking, 0.45);
				break;
			case "fire":
				fx.flash(
					spot(
						game.items[event.item]?.x ?? 0,
						0.6,
						(game.items[event.item]?.z ?? 0) - 1.4
					),
					5,
					colour.gold,
					0.16
				);
				break;
			case "hurt":
				shaking = 1;
				fx.sparks(here, 16, colour.red, 5);
				fx.smoke(here, 1, 3.6, 0.7);
				break;
			case "shield":
				shaking = Math.max(shaking, 0.5);
				fx.flash(here, 11, colour.blue, 0.2);
				fx.sparks(here, 20, colour.blue, 6);
				break;
			case "pickup":
				fx.flash(here, event.what === "gift" ? 3 : 7, colour.gold, 0.14);
				fx.sparks(here, event.what === "gift" ? 4 : 14, colour.gold, 4);
				break;
			case "steal":
				fx.sparks(here, 10, colour.blue, 4);
				break;
			case "ram":
				fx.breakRobot(
					THIEF_GIBS,
					spot(sleigh.at.x, sleigh.at.y, -sleigh.at.z + 5),
					1.25,
					2.2
				);
				shaking = Math.max(shaking, 0.5);
				break;
			case "lost":
				fx.boom(here, 4.4);
				break;
			default:
				break;
		}
	}

	/** Fireworks round the tree for a run that got there. */
	function celebrate(dt: number) {
		if (Math.random() > dt * (still ? 1.2 : 4.5)) {
			return;
		}
		const at = spot(
			(Math.random() - 0.5) * 44,
			GROUND + TREE.height * (0.65 + Math.random() * 0.5),
			TREE_Z + TREE.ahead - 4 + Math.random() * 14
		);
		const tint = festive[Math.floor(Math.random() * festive.length)];
		fx.flash(at, 12, tint, 0.2);
		for (let i = 0; i < 26; i += 1) {
			fx.sparks(at, 1, tint, 11);
		}
	}

	const look = new THREE.Vector3();
	function follow({ dt, ended, game }: SleighShot) {
		const { at } = sleigh;
		const tall = camera.aspect < 0.9;
		const ease = ended > 0 ? 1 - Math.exp(-dt * 2.2) : 1;
		const lost = ended > 0 && !game.finished;
		eye.x += (at.x * (tall ? 0.92 : 0.8) - eye.x) * ease;
		eye.y += ((lost ? 1 : at.y * 0.75) - eye.y) * ease;
		const back = (tall ? 12 : 9.6) + Math.min(6, ended * 3);
		const rush = Math.max(0, game.speed - 20) * 0.045;
		camera.position.set(
			eye.x,
			eye.y + (tall ? 8.6 : 6.7),
			(lost ? -game.z : at.z) + back + rush
		);
		look.set(
			eye.x * 0.94,
			eye.y + (game.finished ? Math.min(5, ended * 3) : 0) - 0.4,
			camera.position.z - back - 13
		);
		camera.up.set(0, 1, 0);
		camera.lookAt(look);
		camera.rotateZ(-game.vx * (still ? 0 : 0.0028));
		if (shaking > 0 && !still) {
			const by = shaking * shaking * 0.42;
			camera.position.x += Math.sin(elapsed * 61) * by;
			camera.position.y += Math.sin(elapsed * 73) * by;
		}
		camera.updateMatrixWorld(true);
	}

	function paint(shot: SleighShot) {
		const { dt, events, game } = shot;
		elapsed += dt;
		lighten(dt);
		closeIn(dt);
		if (laid !== game.seed) {
			laid = game.seed;
			town.lay(game.items);
		}
		shaking = Math.max(0, shaking - dt * 1.9);
		sleigh.step(shot, elapsed);
		town.look(-sleigh.at.z);
		things.step(shot, sleigh.at, elapsed);
		for (const event of events) {
			play(event, game);
		}
		if (game.finished) {
			celebrate(dt);
		}
		fx.step(dt);
		follow(shot);
		air.step(camera.position, elapsed, game.boost > 0 ? 1 : 0);
		renderer.render(scene, camera);
	}

	try {
		frame(canvas.clientWidth || 640, canvas.clientHeight || 360);
		// The first frame would stand still for all of it.
		await warmUp.warm(scene, true);
	} catch (error) {
		dispose();
		throw error;
	}
	return { dispose, frame, paint };
}
