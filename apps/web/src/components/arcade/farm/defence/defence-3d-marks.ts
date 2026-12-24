/**
 * Farm defence in 3D: the small signs over the field that say in numbers what
 * the models show: health bars and a crop's level. Flat, turned to the camera
 * and never hidden behind a model; one draw call for all of them.
 */
import type * as Three from "three";

import { createCrowd } from "./defence-3d-shapes";

/** Enough for a full field and a big wave, with three signs each. */
const MOST = 420;
const PIP = 0.11;

export interface DefenceMarks {
	/** A bar `width` metres wide with `left` (0 to 1) of it full. */
	bar: (at: Three.Vector3, left: number, width: number, foe: boolean) => void;
	dispose: () => void;
	end: () => void;
	/** One gold diamond for each level. */
	level: (at: Three.Vector3, level: number) => void;
	start: (camera: Three.Quaternion) => void;
}

export function createDefenceMarks(
	THREE: typeof Three,
	parent: Three.Object3D
): DefenceMarks {
	const geometry = new THREE.PlaneGeometry(1, 1);
	const material = new THREE.MeshBasicMaterial({
		depthTest: false,
		depthWrite: false,
		toneMapped: false,
		transparent: true,
	});
	const holder = new THREE.Group();
	parent.add(holder);
	const crowd = createCrowd(
		THREE,
		holder,
		[{ geometry, material }],
		MOST,
		false
	);
	for (const mesh of holder.children) {
		mesh.renderOrder = 10;
	}
	const back = new THREE.Color(0x1c_10_0a);
	const crop = new THREE.Color(0x7f_d0_62);
	const robot = new THREE.Color(0xff_7a_66);
	const gold = new THREE.Color(0xff_c8_4a);
	const facing = new THREE.Quaternion();
	const diamond = new THREE.Quaternion();
	const quarter = new THREE.Quaternion().setFromAxisAngle(
		new THREE.Vector3(0, 0, 1),
		Math.PI / 4
	);
	const right = new THREE.Vector3();
	const place = new THREE.Vector3();
	const size = new THREE.Vector3();
	const matrix = new THREE.Matrix4();

	const put = (
		at: Three.Vector3,
		side: number,
		turn: Three.Quaternion,
		width: number,
		height: number,
		colour: Three.Color
	) => {
		place.copy(at).addScaledVector(right, side);
		crowd.add(matrix.compose(place, turn, size.set(width, height, 1)), colour);
	};

	return {
		bar(at, left, width, foe) {
			const full = Math.min(1, Math.max(0, left));
			put(at, 0, facing, width + 0.05, 0.13, back);
			if (full > 0) {
				put(
					at,
					(width * (full - 1)) / 2,
					facing,
					width * full,
					0.08,
					foe ? robot : crop
				);
			}
		},
		dispose() {
			crowd.dispose();
			holder.removeFromParent();
			geometry.dispose();
			material.dispose();
		},
		end: crowd.end,
		level(at, level) {
			for (let i = 0; i < level; i += 1) {
				const side = (i - (level - 1) / 2) * 0.19;
				put(at, side, diamond, PIP + 0.05, PIP + 0.05, back);
				put(at, side, diamond, PIP, PIP, gold);
			}
		},
		start(camera) {
			facing.copy(camera);
			diamond.copy(camera).multiply(quarter);
			right.set(1, 0, 0).applyQuaternion(camera);
			crowd.start();
		},
	};
}
