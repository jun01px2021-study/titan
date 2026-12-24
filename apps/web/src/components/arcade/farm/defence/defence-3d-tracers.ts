/**
 * Farm defence in 3D: the streaks of bullets, needles and electricity. Each is
 * one thin glowing box from where it was fired to where it hits.
 */
import type * as Three from "three";

import { createCrowd } from "./defence-3d-shapes";

type Point = Three.Vector3;

const MOST_TRACERS = 80;

interface Tracer {
	age: number;
	colour: Three.Color;
	from: Point;
	life: number;
	thick: number;
	to: Point;
}

export function createTracers(THREE: typeof Three, parent: Three.Object3D) {
	const tracerParts = {
		geometry: new THREE.BoxGeometry(1, 1, 1),
		material: new THREE.MeshBasicMaterial({
			blending: THREE.AdditiveBlending,
			color: 0xff_ff_ff,
			depthWrite: false,
			toneMapped: false,
			transparent: true,
		}),
	};
	const beams = createCrowd(THREE, parent, [tracerParts], MOST_TRACERS, false);
	let tracers: Tracer[] = [];
	const beamAt = new THREE.Matrix4();
	const beamTurn = new THREE.Quaternion();
	const beamWay = new THREE.Vector3();
	const beamMiddle = new THREE.Vector3();
	const forward = new THREE.Vector3(1, 0, 0);
	const beamColour = new THREE.Color();

	return {
		/** A streak `thick` metres wide, `delay` seconds from now. */
		add(
			from: Point,
			to: Point,
			colour: Three.Color,
			thick: number,
			delay: number
		) {
			if (tracers.length < MOST_TRACERS) {
				tracers.push({
					age: -delay,
					colour,
					from: from.clone(),
					life: 0.11,
					thick,
					to: to.clone(),
				});
			}
		},
		dispose() {
			beams.dispose();
			tracerParts.geometry.dispose();
			tracerParts.material.dispose();
		},
		step(dt: number) {
			beams.start();
			for (const beam of tracers) {
				beam.age += dt;
				const left = 1 - beam.age / beam.life;
				if (beam.age < 0 || left <= 0) {
					continue;
				}
				beamWay.copy(beam.to).sub(beam.from);
				const length = beamWay.length();
				beamTurn.setFromUnitVectors(forward, beamWay.normalize());
				beamMiddle.copy(beam.from).lerp(beam.to, 0.5);
				beamAt.compose(
					beamMiddle,
					beamTurn,
					beamWay.set(length, beam.thick * left, beam.thick * left)
				);
				beams.add(beamAt, beamColour.copy(beam.colour).multiplyScalar(left));
			}
			tracers = tracers.filter(({ age, life }) => age < life);
			beams.end();
		},
	};
}
