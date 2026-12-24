/**
 * Farm defence in 3D: what each robot's weapon looks like when it fires, from
 * the weapon to the crop in its way.
 */
import type * as Three from "three";

import type { DefenceFx } from "./defence-3d-fx";
import type { RobotShot } from "./defence-3d-spec";

export type RobotShots = Readonly<
	Record<RobotShot, (from: Three.Vector3, to: Three.Vector3) => void>
>;

export function createRobotShots(
	THREE: typeof Three,
	fx: DefenceFx
): RobotShots {
	const NEEDLE = new THREE.Color(0x9c_e0_ff);
	const SNIPE = new THREE.Color(0xff_50_40);
	const spot = new THREE.Vector3();
	return {
		bullets(from, to) {
			fx.flash(from, 0.4);
			for (let i = 0; i < 3; i += 1) {
				spot.set(to.x, to.y + (i - 1) * 0.12, to.z + (i - 1) * 0.1);
				fx.tracer(from, spot, undefined, 0.028, i * 0.03);
			}
			fx.sparks(to, 2);
		},
		flames(from, to) {
			fx.flames(from, to);
		},
		grenade(from, to) {
			fx.flash(from, 0.35);
			fx.lob("bomb", from, to, 0.4, () => fx.boom(to, 1.1));
		},
		rocket(from, to) {
			fx.flash(from, 0.45);
			fx.rocket(from, to, 0.28, () => fx.boom(to, 1.2));
		},
		sniper(from, to) {
			fx.flash(from, 0.5);
			fx.tracer(from, to, SNIPE, 0.045);
			fx.sparks(to, 5);
		},
		syringe(from, to) {
			for (let i = 0; i < 2; i += 1) {
				fx.tracer(from, to, NEEDLE, 0.03, i * 0.05);
			}
		},
	};
}
