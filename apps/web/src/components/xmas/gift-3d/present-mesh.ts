// The present itself, built from plain shapes: a hollow box in its paper, a
// lid, a ribbon crossing both, a bow of two loops and two tails, a light
// inside in the reward's colour (./reward-colour.ts) and a soft shadow.
// `apply` puts it in a pose from ./timeline.ts.
// Units: the box is 1.2 wide, 0.8 high and 1 deep, standing on y = 0.

import type { StageKit } from "@hype/tf-stage";
import type * as Three from "three";

import { paperTexture, shadowTexture } from "./paper-texture";
import { TOKEN_GLOW } from "./reward-colour";
import type { GiftPose } from "./timeline";
import type { GiftWrap } from "./wraps";

export const BOX = { d: 1, h: 0.8, w: 1.2 } as const;
const LID = { h: 0.2, over: 0.06 } as const;
const BAND = 0.16;
/** The paper inside the box. */
const LINING = "#efe1c2";
/** How far the lining takes the glow's colour, so it reads and is not white. */
const LINING_TINT = 0.75;
/** Where the lid lands: leaning on the box's left side. */
const LID_REST = {
	tilt: 1.32,
	x: -(BOX.w / 2 + 0.2),
	y: 0.64,
	z: 0.05,
} as const;

export interface PresentMesh {
	apply: (pose: GiftPose) => void;
	dispose: () => void;
	group: Three.Group;
	/** The colour of the light inside the open box ("#rrggbb"). */
	setGlow: (colour: string) => void;
}

/** The two loops, the knot and the tails, sitting on the lid's top. */
function buildBow(kit: StageKit, ribbon: Three.Material, knot: Three.Material) {
	const { THREE } = kit;
	const bow = new THREE.Group();
	const loop = new THREE.TorusGeometry(0.15, 0.045, 10, 28);
	for (const side of [-1, 1]) {
		const mesh = new THREE.Mesh(loop, ribbon);
		mesh.scale.set(1, 0.7, 0.55);
		mesh.position.set(side * 0.13, 0.1, 0);
		mesh.rotation.set(0, side * 0.35, side * -0.5);
		bow.add(mesh);
	}
	const tail = new THREE.BoxGeometry(0.09, 0.02, 0.34);
	for (const side of [-1, 1]) {
		const mesh = new THREE.Mesh(tail, ribbon);
		mesh.position.set(side * 0.07, 0.015, 0.14);
		mesh.rotation.set(0.25, side * 0.45, 0);
		bow.add(mesh);
	}
	const middle = new THREE.Mesh(new THREE.SphereGeometry(0.075, 16, 12), knot);
	middle.position.y = 0.07;
	middle.scale.set(1, 0.85, 0.85);
	bow.add(middle);
	return bow;
}

/** A band of ribbon round a box of `size` (two bands make the cross). */
function bands(
	kit: StageKit,
	size: { d: number; h: number; w: number },
	material: Three.Material
): Three.Mesh[] {
	const { THREE } = kit;
	const pad = 0.012;
	return [
		new THREE.Mesh(
			new THREE.BoxGeometry(BAND, size.h + pad, size.d + pad),
			material
		),
		new THREE.Mesh(
			new THREE.BoxGeometry(size.w + pad, size.h + pad, BAND),
			material
		),
	];
}

/**
 * Builds the present in `wrap`. `bare`: wrapped paper only, no ribbon or
 * bow (a Secret Santa parcel with nothing in it yet).
 */
export function buildPresent(
	kit: StageKit,
	wrap: GiftWrap,
	bare = false
): PresentMesh {
	const { THREE } = kit;
	const owned: { dispose: () => void }[] = [];
	const keep = <T extends { dispose: () => void }>(thing: T): T => {
		owned.push(thing);
		return thing;
	};

	const paperMap = keep(paperTexture(kit, wrap, 2));
	const paper = keep(
		new THREE.MeshStandardMaterial({ map: paperMap, roughness: 0.62 })
	);
	const hidden = keep(new THREE.MeshBasicMaterial({ visible: false }));
	const inside = keep(
		new THREE.MeshStandardMaterial({
			color: LINING,
			emissive: TOKEN_GLOW,
			emissiveIntensity: 0,
			roughness: 0.9,
			side: THREE.BackSide,
		})
	);
	const ribbon = keep(
		new THREE.MeshStandardMaterial({
			color: wrap.ribbon,
			metalness: 0.15,
			roughness: 0.32,
			transparent: true,
		})
	);
	const knot = keep(
		new THREE.MeshStandardMaterial({
			color: wrap.ribbonDark,
			metalness: 0.15,
			roughness: 0.4,
		})
	);

	const group = new THREE.Group();
	// The rig is what shakes: box and lid together, pivoting on the floor.
	const rig = new THREE.Group();
	group.add(rig);

	// The box: outside in paper with no top face, inside a slightly smaller
	// box seen from within (its own back faces), so the open box is hollow.
	const outer = new THREE.Mesh(
		keep(new THREE.BoxGeometry(BOX.w, BOX.h, BOX.d)),
		[paper, paper, hidden, paper, paper, paper]
	);
	outer.position.y = BOX.h / 2;
	const inner = new THREE.Mesh(
		keep(new THREE.BoxGeometry(BOX.w - 0.03, BOX.h - 0.02, BOX.d - 0.03)),
		[inside, inside, hidden, inside, inside, inside]
	);
	inner.position.y = BOX.h / 2 + 0.01;
	rig.add(outer, inner);

	const bodyBands = bare ? [] : bands(kit, BOX, ribbon);
	for (const band of bodyBands) {
		band.position.y = BOX.h / 2;
		keep(band.geometry);
		rig.add(band);
	}

	// The lid: its centre sits so its skirt covers the top of the box.
	const lidSize = { d: BOX.d + LID.over, h: LID.h, w: BOX.w + LID.over };
	const lidHome = BOX.h - LID.h / 2 + 0.06;
	const lid = new THREE.Group();
	lid.position.y = lidHome;
	lid.add(
		new THREE.Mesh(
			keep(new THREE.BoxGeometry(lidSize.w, lidSize.h, lidSize.d)),
			paper
		)
	);
	const lidBands = bare ? [] : bands(kit, lidSize, ribbon);
	for (const band of lidBands) {
		keep(band.geometry);
		lid.add(band);
	}
	rig.add(lid);

	const bow = bare ? null : buildBow(kit, ribbon, knot);
	if (bow) {
		bow.position.y = lidHome + LID.h / 2;
		bow.traverse((node) => {
			if ((node as Partial<Three.Mesh>).isMesh === true) {
				keep((node as Three.Mesh).geometry);
			}
		});
		rig.add(bow);
	}

	const light = new THREE.PointLight(TOKEN_GLOW, 0, 3, 1.6);
	light.position.set(0, BOX.h * 0.7, 0);
	rig.add(light);

	const shadowMap = keep(shadowTexture(kit));
	const shadow = new THREE.Mesh(
		keep(new THREE.PlaneGeometry(2.6, 2.1)),
		keep(
			new THREE.MeshBasicMaterial({
				depthWrite: false,
				map: shadowMap,
				transparent: true,
			})
		)
	);
	shadow.rotation.x = -Math.PI / 2;
	shadow.position.y = 0.002;
	group.add(shadow);

	const bowHome = bow?.position.clone();
	const lining = new THREE.Color(LINING);
	const glowColour = new THREE.Color(TOKEN_GLOW);

	function apply(pose: GiftPose) {
		rig.rotation.set(0, pose.twist, pose.tilt);
		rig.position.y = pose.hop;

		if (bow && bowHome) {
			const k = pose.bowOff;
			bow.visible = k < 1;
			bow.position.set(
				bowHome.x,
				bowHome.y + 1.1 * k - 0.6 * k * k,
				bowHome.z - 0.45 * k
			);
			bow.rotation.set(-2.6 * k, 0.8 * k, 0);
			const scale = 1 - Math.max(0, (k - 0.6) / 0.4);
			bow.scale.setScalar(Math.max(0.001, scale));
		}

		ribbon.opacity = 1 - pose.ribbonOff;
		for (const band of [...bodyBands, ...lidBands]) {
			band.visible = pose.ribbonOff < 1;
		}
		for (const band of bodyBands) {
			band.position.y = BOX.h / 2 - 0.12 * pose.ribbonOff;
		}

		// The lid lifts straight up, then swings over and leans on the box.
		const k = pose.lidOpen;
		const up = 1 - (1 - Math.min(1, k / 0.45)) ** 2;
		const over = Math.max(0, (k - 0.4) / 0.6);
		const swing = over * over * (3 - 2 * over);
		const liftY = lidHome + 0.6 * up;
		lid.position.set(
			LID_REST.x * swing,
			liftY + (LID_REST.y - liftY) * swing,
			LID_REST.z * swing
		);
		lid.rotation.set(-0.15 * up * (1 - swing), 0, LID_REST.tilt * swing);

		inside.color.copy(lining).lerp(glowColour, LINING_TINT * pose.glow);
		inside.emissiveIntensity = 0.55 * pose.glow;
		light.intensity = 2.4 * pose.glow;
	}

	return {
		apply,
		dispose: () => {
			for (const thing of owned) {
				thing.dispose();
			}
		},
		group,
		setGlow: (colour: string) => {
			glowColour.set(colour);
			inside.emissive.set(colour);
			light.color.set(colour);
		},
	};
}
