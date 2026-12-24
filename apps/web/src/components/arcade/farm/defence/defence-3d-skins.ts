/**
 * Farm defence in 3D: how a robot is coloured. As it is, wet with Jarate, or
 * just hit or sapped; the other colours are made when one is first needed.
 */
import { cloneSurface } from "@hype/tf-stage";
import type * as Three from "three";

export type Skin = "hit" | "plain" | "sapped" | "soaked";
const SKINS: Readonly<
	Record<Exclude<Skin, "plain">, { glow: number; paint: number }>
> = {
	hit: { glow: 0x5a_1c_10, paint: 0xff_c0_b0 },
	sapped: { glow: 0x10_3a_70, paint: 0xa0_d0_ff },
	soaked: { glow: 0x38_30_00, paint: 0xff_e8_60 },
};

export function createSkins(THREE: typeof Three) {
	const skins = new Map<Three.Material, Map<Skin, Three.Material>>();

	function skinned(material: Three.Material, skin: Skin): Three.Material {
		if (skin === "plain") {
			return material;
		}
		const own = skins.get(material) ?? new Map<Skin, Three.Material>();
		skins.set(material, own);
		let hit = own.get(skin);
		if (!hit) {
			hit = cloneSurface(material);
			const standard = hit as Three.MeshStandardMaterial;
			const { glow, paint } = SKINS[skin];
			standard.color?.multiply(new THREE.Color(paint));
			standard.emissive?.set(glow);
			own.set(skin, hit);
		}
		return hit;
	}

	return {
		dispose() {
			for (const own of skins.values()) {
				for (const material of own.values()) {
					material.dispose();
				}
			}
		},
		/** Colours a mesh; `userData.plain` is what it wore when it was made. */
		wear(mesh: Three.Mesh, skin: Skin) {
			const plain = mesh.userData.plain as Three.Material | Three.Material[];
			mesh.material = Array.isArray(plain)
				? plain.map((one) => skinned(one, skin))
				: skinned(plain, skin);
		},
	};
}
