/**
 * Titan Farm in 3D: the bed and its crop. The bed is TF2's crate scaled to
 * its width with TF2 soil in its tray and a soft shadow under it; the crop
 * is farm-3d-spec.ts's pieces for a crop and a stage, standing on the soil.
 */

import type { StageKit } from "@hype/tf-stage";
import type * as Three from "three";
import { softShadow } from "./farm-3d-fx";
import { disposeClone, type FarmModels } from "./farm-3d-models";
import {
	cropPieces,
	FARM_BED,
	FARM_CROP_SCALE,
	FARM_SOIL_SACKS,
	FARM_SOIL_TINTS,
} from "./farm-3d-spec";
import type { FarmStage } from "./farm-art-crops";

/** What water does to the soil's colour. */
const SOIL_WET = 0x6e_5a_50;

export interface FarmBed {
	dispose: () => void;
	/** The crate's height, metres. */
	height: number;
	/** Shows the soil of a tier: its colour, and its sacks by the bed. */
	setSoil: (tier: number) => Promise<void>;
	/** The soil's height in the tray, metres. */
	soilY: number;
	/** Darkens the soil, 0 dry to 1 soaked. */
	wet: (amount: number) => void;
}

/** What every bed shares: the soil's picture and the soft shadow. */
export interface FarmBedParts {
	dispose: () => void;
	shadow: Three.Texture;
	soil: Three.Texture;
}

export async function createBedParts(
	kit: StageKit,
	soilUrl: string
): Promise<FarmBedParts> {
	const { THREE } = kit;
	const soil = await new THREE.TextureLoader().loadAsync(soilUrl);
	soil.colorSpace = THREE.SRGBColorSpace;
	soil.wrapS = THREE.RepeatWrapping;
	soil.wrapT = THREE.RepeatWrapping;
	soil.repeat.set(1.6, 0.6);
	const shadow = softShadow(THREE);
	return {
		dispose() {
			soil.dispose();
			shadow.dispose();
		},
		shadow,
		soil,
	};
}

/** A bed: the crate, scaled to its width, with TF2 soil in its tray. */
export async function createFarmBed(
	kit: StageKit,
	models: FarmModels,
	options: { farm: Three.Group; parts: FarmBedParts }
): Promise<FarmBed> {
	const { THREE } = kit;
	const { farm, parts } = options;
	const bedGltf = await models.model(FARM_BED.model);
	const crate = kit.cloneSkinned(bedGltf.scene);
	const crateBox = new THREE.Box3().setFromObject(crate);
	const crateSize = crateBox.getSize(new THREE.Vector3());
	const crateTurn = new THREE.Group();
	crateTurn.add(crate);
	if (crateSize.z > crateSize.x) {
		crateTurn.rotation.y = Math.PI / 2;
	}
	crateTurn.updateMatrixWorld(true);
	const turnedBox = new THREE.Box3().setFromObject(crateTurn);
	const turnedSize = turnedBox.getSize(new THREE.Vector3());
	const bedScale = FARM_BED.width / turnedSize.x;
	const bed = new THREE.Group();
	const mid = turnedBox.getCenter(new THREE.Vector3());
	crateTurn.position.set(-mid.x, -turnedBox.min.y, -mid.z);
	bed.add(crateTurn);
	bed.scale.setScalar(bedScale);
	farm.add(bed);
	const bedHeight = turnedSize.y * bedScale;
	const bedDepth = turnedSize.z * bedScale;
	const soilY = bedHeight * 0.82;

	const soilMaterial = new THREE.MeshStandardMaterial({
		color: FARM_SOIL_TINTS[0],
		map: parts.soil,
		roughness: 1,
	});
	const soilDry = new THREE.Color(FARM_SOIL_TINTS[0]);
	const soilWet = new THREE.Color(SOIL_WET);
	const sacks: Three.Object3D[] = [];
	let soilTier = 0;
	const soil = new THREE.Mesh(
		new THREE.PlaneGeometry(FARM_BED.width * 0.9, bedDepth * 0.8),
		soilMaterial
	);
	soil.rotation.x = -Math.PI / 2;
	soil.position.y = soilY;
	soil.receiveShadow = true;
	farm.add(soil);

	// A soft shadow under the bed: the map's light is baked, so nothing new
	// standing in it casts one on its floor.
	const shade = new THREE.Mesh(
		new THREE.PlaneGeometry(FARM_BED.width * 1.5, bedDepth * 2),
		new THREE.MeshBasicMaterial({
			depthWrite: false,
			map: parts.shadow,
			transparent: true,
		})
	);
	shade.rotation.x = -Math.PI / 2;
	shade.position.y = 0.012;
	shade.renderOrder = 1;
	farm.add(shade);

	return {
		dispose() {
			soilMaterial.dispose();
			soil.geometry.dispose();
			shade.geometry.dispose();
			shade.material.dispose();
		},
		height: bedHeight,
		async setSoil(tier) {
			if (tier === soilTier) {
				return;
			}
			soilTier = tier;
			soilDry.setHex(FARM_SOIL_TINTS[tier] ?? FARM_SOIL_TINTS[0]);
			soilWet.setHex(SOIL_WET).multiply(soilDry);
			const added = await Promise.all(
				FARM_SOIL_SACKS.slice(0, tier).map((spec) => models.piece(spec))
			);
			if (tier !== soilTier) {
				for (const part of added) {
					disposeClone(part);
				}
				return;
			}
			for (const old of sacks.splice(0)) {
				farm.remove(old);
				disposeClone(old);
			}
			for (const part of added) {
				part.position.z += bedDepth / 2;
				farm.add(part);
				sacks.push(part);
			}
		},
		soilY,
		wet(amount) {
			soilMaterial.color.copy(soilDry).lerp(soilWet, amount);
		},
	};
}

export interface FarmCrop {
	/** The crop's pieces, swayed and lifted from the foot. */
	body: Three.Group;
	/** The crop's foot on the soil, scaled for a pop or a drink. */
	root: Three.Group;
	/** Shows this crop at this stage, or none; a later call wins. */
	set: (id: string | null, stage: FarmStage) => Promise<void>;
}

/** The crop, on the soil. */
export function createFarmCrop(
	kit: StageKit,
	models: FarmModels,
	options: { farm: Three.Group; soilY: number }
): FarmCrop {
	const { THREE } = kit;
	const root = new THREE.Group();
	root.position.y = options.soilY;
	options.farm.add(root);
	const body = new THREE.Group();
	body.scale.setScalar(FARM_CROP_SCALE);
	root.add(body);
	let cropKey = "";
	let cropToken = 0;

	async function set(id: string | null, stage: FarmStage) {
		const key = id ? `${id}:${stage}` : "";
		if (key === cropKey) {
			return;
		}
		cropKey = key;
		cropToken += 1;
		const mine = cropToken;
		const parts = id
			? await Promise.all(
					cropPieces(id, stage).map((spec) => models.piece(spec))
				)
			: [];
		if (mine !== cropToken) {
			for (const part of parts) {
				disposeClone(part);
			}
			return;
		}
		for (const old of [...body.children]) {
			body.remove(old);
			disposeClone(old);
		}
		for (const part of parts) {
			body.add(part);
		}
	}

	return { body, root, set };
}
