/**
 * Farm defence in 3D: the models that fly. Rockets, jars and scrap follow a
 * path to their mark; the pieces of a robot are thrown, fall and bounce.
 */
import type { StageKit } from "@hype/tf-stage";
import type * as Three from "three";

import {
	type Crowd,
	createCrowd,
	type Shape,
	type ShapeStock,
} from "./defence-3d-shapes";

type Point = Three.Vector3;

const GRAVITY = 9.8;
/** The most copies of one model in the air. */
const MOST_FLYING = 40;

interface Flyer {
	age: number;
	at: Point;
	crowd: string;
	done?: () => void;
	/** The way its nose points, or null to tumble. */
	heading: Three.Quaternion | null;
	life: number;
	/** Its place at `age`, when it flies to a mark; else it is thrown. */
	path?: (k: number, at: Point) => void;
	scale: number;
	/** Leaves smoke behind it. */
	smokes: boolean;
	speed: Point;
	spin: Point;
	turn: Three.Euler;
}

export function createFlyers(
	{ THREE }: StageKit,
	parent: Three.Object3D,
	stock: ShapeStock,
	options: {
		shadows: boolean;
		/** Leaves a puff behind a flyer that smokes. */
		smoke: (at: Point) => void;
	}
) {
	const vec = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
	const crowds = new Map<string, Crowd>();
	const asked = new Map<string, Promise<void>>();
	let flyers: Flyer[] = [];

	function stand(key: string, shape: Shape) {
		crowds.set(
			key,
			createCrowd(THREE, parent, shape.parts, MOST_FLYING, options.shadows)
		);
	}

	/** Loads a model that will fly, at TF2's own size. */
	function warm(model: string, turn = 0): Promise<void> {
		let hit = asked.get(model);
		if (!hit) {
			hit = stock.loose(model, 1, turn).then((shape) => stand(model, shape));
			hit.catch(() => asked.delete(model));
			asked.set(model, hit);
		}
		return hit;
	}

	const flyAt = new THREE.Matrix4();
	const flyTurn = new THREE.Quaternion();
	const flySize = vec(1, 1, 1);
	const flyBefore = vec(0, 0, 0);

	/** Moves one flyer on; false once it is done. */
	function stepFlyer(flyer: Flyer, dt: number): boolean {
		flyer.age += dt;
		const k = flyer.age / flyer.life;
		if (k >= 1) {
			return false;
		}
		if (flyer.path) {
			flyBefore.copy(flyer.at);
			flyer.path(k, flyer.at);
			if (flyer.smokes && Math.random() < 0.8) {
				options.smoke(flyBefore);
			}
		} else {
			flyer.speed.y -= GRAVITY * dt;
			flyer.at.addScaledVector(flyer.speed, dt);
			if (flyer.at.y < 0.08) {
				flyer.at.y = 0.08;
				flyer.speed.set(
					flyer.speed.x * 0.45,
					Math.abs(flyer.speed.y) * 0.32,
					flyer.speed.z * 0.45
				);
				flyer.spin.multiplyScalar(0.4);
			}
		}
		flyer.turn.set(
			flyer.turn.x + flyer.spin.x * dt,
			flyer.turn.y + flyer.spin.y * dt,
			flyer.turn.z + flyer.spin.z * dt
		);
		return true;
	}

	function step(dt: number) {
		for (const crowd of crowds.values()) {
			crowd.start();
		}
		const landed: Flyer[] = [];
		flyers = flyers.filter((flyer) => {
			const flies = stepFlyer(flyer, dt);
			if (!flies) {
				landed.push(flyer);
			}
			return flies;
		});
		for (const flyer of flyers) {
			// It shrinks away at the end instead of blinking out.
			const left = flyer.life - flyer.age;
			const size =
				flyer.path || left > 0.35 ? flyer.scale : (flyer.scale * left) / 0.35;
			if (flyer.heading) {
				flyTurn.copy(flyer.heading);
			} else {
				flyTurn.setFromEuler(flyer.turn);
			}
			flyAt.compose(flyer.at, flyTurn, flySize.setScalar(Math.max(0.01, size)));
			crowds.get(flyer.crowd)?.add(flyAt);
		}
		for (const crowd of crowds.values()) {
			crowd.end();
		}
		for (const { done } of landed) {
			done?.();
		}
	}

	const launch = (
		crowd: string,
		at: Point,
		flight: Partial<Omit<Flyer, "age" | "at" | "crowd">> & { life: number }
	) => {
		flyers.push({
			age: 0,
			at: at.clone(),
			crowd,
			heading: null,
			scale: 1,
			smokes: false,
			speed: vec(0, 0, 0),
			spin: vec(0, 0, 0),
			turn: new THREE.Euler(),
			...flight,
		});
	};

	return {
		dispose() {
			for (const crowd of crowds.values()) {
				crowd.dispose();
			}
		},
		/** Whether copies of this model can fly yet. */
		has: (model: string) => crowds.has(model),
		launch,
		step,
		warm,
	};
}
