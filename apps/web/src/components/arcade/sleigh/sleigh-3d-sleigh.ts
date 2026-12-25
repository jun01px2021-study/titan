/**
 * Smissmas Sleigh Run in 3D: the sleigh. A cart from Snowycoast on its
 * runners, a heap of presents that shrinks as they go, and two Scout robots
 * with antlers to pull it.
 */
import type { RobotKit, StageKit, StageRobot } from "@hype/tf-stage";
import { putOn } from "@hype/tf-stage";
import type * as Three from "three";
import {
	createCrowd,
	type ShapeStock,
} from "../farm/defence/defence-3d-shapes";
import { softGlow } from "../farm/defence/defence-3d-sprites";
import type { FarmModels } from "../farm/farm-3d-models";
import { bubblePicture } from "./sleigh-3d-art";
import { ANTLERS, CLIPS, PRESENT, REINDEER, SLED } from "./sleigh-3d-spec";
import { giftsFlown, type SleighShot, spotOf } from "./sleigh-painter";

/** Where the two run, from the sleigh's middle. */
const TEAM = [-0.82, 0.82] as const;
const AHEAD = -2.75;
const BIG = 1.02;
/** The most presents that lie on the sleigh to be seen. */
const HEAP = 14;
/** How many of them lie below each layer. */
const LAYERS = [0, 6, 11] as const;

export const PRESENT_TINTS = [
	0xff_ff_ff, 0xff_c9_a8, 0xb8_ff_c0, 0xa8_d4_ff, 0xff_f0_90, 0xe8_b8_ff,
] as const;

export interface SleighBody {
	/** Where it is this frame. */
	at: Three.Vector3;
	dispose: () => void;
	step: (shot: SleighShot, elapsed: number) => void;
}

/** Two short poles and a strap: what the pair pulls with. */
function harness(THREE: typeof Three): Three.Mesh {
	const points = (side: number) => [
		new THREE.Vector3(side * 0.42, 0.55, -0.9),
		new THREE.Vector3(side * 0.62, 0.62, -1.9),
		new THREE.Vector3(side * 0.72, 0.95, AHEAD + 0.1),
	];
	const tubes = [-1, 1].map(
		(side) =>
			new THREE.TubeGeometry(
				new THREE.CatmullRomCurve3(points(side)),
				10,
				0.035,
				5
			)
	);
	const [left, right] = tubes as [Three.TubeGeometry, Three.TubeGeometry];
	const material = new THREE.MeshLambertMaterial({ color: 0x9c_2a_24 });
	const mesh = new THREE.Mesh(left, material);
	mesh.add(new THREE.Mesh(right, material));
	return mesh;
}

export async function createSleighBody(
	kit: StageKit,
	scene: Three.Object3D,
	{
		base,
		models,
		robots,
		stock,
	}: {
		base: string;
		models: FarmModels;
		robots: RobotKit;
		stock: ShapeStock;
	}
): Promise<SleighBody> {
	const { THREE } = kit;
	const root = new THREE.Group();
	const [sled, mould, present] = await Promise.all([
		models.piece({ at: [0, 0, 1], height: 1.75, model: SLED, turn: 90 }),
		robots.mould(REINDEER),
		stock.pieces([{ at: [0, -0.3, 0], height: 0.62, model: PRESENT }]),
	]);
	root.add(sled);
	const straps = harness(THREE);
	root.add(straps);

	const team: StageRobot[] = await Promise.all(
		TEAM.map(async (x) => {
			const robot = mould.make();
			robot.root.position.set(x, 0, AHEAD);
			robot.root.rotation.y = Math.PI;
			robot.root.scale.setScalar(BIG);
			const [body] = robot.root.children;
			if (body) {
				// The copy has bones of its own: the note of the first one's is no use.
				body.userData = {};
				await putOn(THREE, (url) => models.load(url), base, body, [
					{ model: ANTLERS },
				]);
			}
			root.add(robot.root);
			return robot;
		})
	);
	const run = mould.clips.get(CLIPS.run);

	const heap = createCrowd(THREE, root, present.parts, HEAP, false);
	const tints = PRESENT_TINTS.map((tint) => new THREE.Color(tint));
	const heapAt = Array.from({ length: HEAP }, (_, i) => {
		const layer = LAYERS.findLastIndex((from) => i >= from);
		const place = i - (LAYERS[layer] ?? 0);
		const across = ((place % 2) - 0.5) * (layer === 0 ? 1 : 0.8);
		return new THREE.Matrix4().compose(
			new THREE.Vector3(
				across * 0.68,
				1.02 + layer * 0.5,
				0.35 + Math.floor(place / 2) * 0.62 + layer * 0.22
			),
			new THREE.Quaternion().setFromAxisAngle(
				new THREE.Vector3(0, 1, 0),
				(i * 2.4) % 1.2
			),
			new THREE.Vector3(1, 1, 1)
		);
	});
	let heaped = -1;

	const glowMap = softGlow(THREE);
	const bubbleMap = bubblePicture(THREE);
	const sprite = (map: Three.Texture, tint: number, size: number) => {
		const made = new THREE.Sprite(
			new THREE.SpriteMaterial({
				blending: THREE.AdditiveBlending,
				color: tint,
				depthWrite: false,
				fog: false,
				map,
				toneMapped: false,
				transparent: true,
			})
		);
		made.scale.setScalar(size);
		root.add(made);
		return made;
	};
	const bubble = sprite(bubbleMap, 0x4a_90_c8, 5.8);
	bubble.position.set(0, 1.2, -1);
	bubble.renderOrder = 7;
	const nose = TEAM.map((x) => {
		const glow = sprite(glowMap, 0xff_3a_2a, 0.7);
		glow.position.set(x, 1.92, AHEAD - 0.38);
		return glow;
	});
	const lantern = sprite(glowMap, 0xff_c0_60, 1.6);
	lantern.position.set(0, 1.15, 2.6);
	scene.add(root);

	/** The way it leans: into a turn, up to the tree, or down between roofs. */
	function lean({ ended, game }: SleighShot) {
		if (ended > 0 && !game.finished) {
			root.rotation.set(-Math.min(0.9, ended), ended * 1.3, ended * 1.6, "YXZ");
			return;
		}
		root.rotation.set(
			ended > 0 ? 0.42 : game.vy * 0.022,
			-game.vx * 0.022,
			-game.vx * 0.034,
			"YXZ"
		);
	}

	function light({ ended, game }: SleighShot, elapsed: number) {
		for (const one of nose) {
			one.material.opacity = 0.65 + Math.sin(elapsed * 6) * 0.3;
		}
		bubble.visible = game.shield && ended === 0;
		bubble.material.rotation = Math.sin(elapsed * 1.7) * 0.2;
		const fast = game.boost > 0;
		lantern.scale.setScalar(fast ? 3.6 : 0.9);
		lantern.material.color.setHex(fast ? 0xff_8a_30 : 0xff_c0_60);
	}

	/** Lays as many presents on it as are left. */
	function load(shot: SleighShot) {
		const left = Math.max(0, shot.game.presents - giftsFlown(shot));
		const shows = Math.min(HEAP, left);
		if (shows === heaped) {
			return;
		}
		heaped = shows;
		heap.start();
		for (let i = 0; i < shows; i += 1) {
			heap.add(heapAt[i] as Three.Matrix4, tints[(i * 5 + 1) % tints.length]);
		}
		heap.end();
	}

	const at = new THREE.Vector3();
	return {
		at,
		dispose() {
			root.removeFromParent();
			heap.dispose();
			glowMap.dispose();
			bubbleMap.dispose();
			for (const one of [bubble, lantern, ...nose]) {
				one.material.dispose();
			}
			straps.traverse((node) => (node as Three.Mesh).geometry.dispose());
			(straps.material as Three.Material).dispose();
		},
		step(shot, elapsed) {
			const { ended, game } = shot;
			const spot = spotOf(shot);
			at.set(spot.x, spot.y, -spot.z);
			root.position.copy(at);
			root.position.y += Math.sin(elapsed * 3.1) * 0.07 - 0.6;
			lean(shot);
			// Nothing hurts for a moment: it flickers so that shows.
			const blink = game.safe > 0 && ended === 0;
			root.visible = !blink || Math.floor(elapsed * 11) % 2 === 0;
			if (run) {
				const pace = 0.75 + (game.speed / 30) * 0.7;
				for (const [index, robot] of team.entries()) {
					robot.pose([
						{ clip: run, time: elapsed * pace + index * 0.31, weight: 1 },
					]);
				}
			}
			light(shot, elapsed);
			load(shot);
		},
	};
}
