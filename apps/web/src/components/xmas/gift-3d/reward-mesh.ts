// The reward as a 3D object, sized to fit over the box and standing on
// y = 0: a TF2 item's real model (the GLB of @hype/tf-stage's asset
// pipeline), the currency coins and gem of components/core/coin, a Titan
// Plus token, or a card with the art (./reward-card.ts). A model that fails
// to load falls back to the card, so something always comes out of the box.

import {
	DEFAULT_ASSET_BASE,
	itemModelUrl,
	type StageKit,
} from "@hype/tf-stage";
import type * as Three from "three";
import type { GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";

import { buildCard } from "./reward-card";
import {
	type GiftReward,
	type GiftToken,
	modelCandidates,
} from "./reward-kind";

/** The largest side of a reward, in box units (the box is 1.2 wide). */
const FIT = { card: 0.72, model: 0.85, token: 0.62 } as const;

export interface RewardMesh {
	dispose: () => void;
	group: Three.Group;
	setOpacity: (opacity: number) => void;
}

/** GLBs by URL, loaded once per page (every present shares them). */
const glbs = new Map<string, Promise<GLTF>>();
let loader: InstanceType<StageKit["GLTFLoader"]> | null = null;

function loadGlb(kit: StageKit, url: string): Promise<GLTF> {
	let hit = glbs.get(url);
	if (!hit) {
		if (!loader) {
			const { GLTFLoader, MeshoptDecoder, THREE } = kit;
			loader = new GLTFLoader();
			loader.setMeshoptDecoder(MeshoptDecoder);
			// GLB textures load as <img> (blob: images pass the CSP).
			loader.register((parser) => {
				parser.textureLoader = new THREE.TextureLoader(parser.options.manager);
				return { name: "TITAN_img_textures" };
			});
		}
		hit = loader.loadAsync(url);
		hit.catch(() => glbs.delete(url));
		glbs.set(url, hit);
	}
	return hit;
}

/** The first of the model's candidate files that loads. */
async function loadModel(kit: StageKit, model: string): Promise<GLTF> {
	let failure: unknown = null;
	for (const path of modelCandidates(model)) {
		try {
			// biome-ignore lint/performance/noAwaitInLoops: candidates are fallbacks, tried in order until one loads
			return await loadGlb(kit, itemModelUrl(DEFAULT_ASSET_BASE, path));
		} catch (error) {
			failure = error;
		}
	}
	throw failure;
}

/** A copy of the model with its own materials, standing up. */
function modelCopy(kit: StageKit, gltf: GLTF): Three.Group {
	const { THREE } = kit;
	const copy = kit.cloneSkinned(gltf.scene);
	let skinned = false;
	copy.traverse((node) => {
		if ((node as Partial<Three.Mesh>).isMesh !== true) {
			return;
		}
		const mesh = node as Three.Mesh;
		skinned ||= (node as Partial<Three.SkinnedMesh>).isSkinnedMesh === true;
		const list = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
		const copies = list.map((material) => {
			const own = material.clone() as Three.MeshStandardMaterial;
			const extras = own.userData as { rn_alpha?: string; rn_tint?: string };
			if (extras.rn_alpha === "test") {
				own.transparent = false;
				own.alphaTest = 0.5;
				own.side = THREE.DoubleSide;
			} else if (extras.rn_alpha !== "blend") {
				own.transparent = false;
			}
			if (typeof extras.rn_tint === "string") {
				own.color?.multiply(new THREE.Color(extras.rn_tint));
			}
			return own;
		});
		mesh.material = Array.isArray(mesh.material)
			? copies
			: (copies[0] as Three.Material);
	});
	const upright = new THREE.Group();
	upright.add(copy);
	// Skinned items come over lying on their backs (Source's up is z).
	if (skinned) {
		upright.rotation.x = -Math.PI / 2;
	}
	upright.userData.precise = skinned;
	return upright;
}

/** The Titan Plus token: a gold coin with a raised plus on both faces. */
function buildPlusToken(kit: StageKit): Three.Group {
	const { THREE } = kit;
	const canvas = document.createElement("canvas");
	canvas.width = 256;
	canvas.height = 256;
	const ctx = canvas.getContext("2d");
	if (ctx) {
		const ground = ctx.createRadialGradient(100, 90, 10, 128, 128, 128);
		ground.addColorStop(0, "#ffe9a8");
		ground.addColorStop(1, "#c9922e");
		ctx.fillStyle = ground;
		ctx.fillRect(0, 0, 256, 256);
		ctx.strokeStyle = "#8a5a12";
		ctx.lineWidth = 10;
		ctx.beginPath();
		ctx.arc(128, 128, 110, 0, Math.PI * 2);
		ctx.stroke();
		ctx.fillStyle = "#7a4c0c";
		ctx.fillRect(108, 58, 40, 140);
		ctx.fillRect(58, 108, 140, 40);
	}
	const map = new THREE.CanvasTexture(canvas);
	map.colorSpace = THREE.SRGBColorSpace;
	const face = new THREE.MeshStandardMaterial({
		map,
		metalness: 0.6,
		roughness: 0.35,
	});
	const rim = new THREE.MeshStandardMaterial({
		color: "#d7a640",
		metalness: 0.9,
		roughness: 0.3,
	});
	const coin = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 0.18, 48), [
		rim,
		face,
		face,
	]);
	coin.rotation.x = Math.PI / 2;
	const group = new THREE.Group();
	group.add(coin);
	return group;
}

/** A currency coin, the gem or the Plus token. */
async function buildToken(
	kit: StageKit,
	token: GiftToken
): Promise<Three.Group> {
	if (token === "plus") {
		return buildPlusToken(kit);
	}
	const coins = await import("@/components/core/coin/coin-scene");
	if (token === "gems") {
		return coins.buildGem();
	}
	return token === "luckycoins"
		? coins.buildLuckyCoin(256)
		: coins.buildCoin(256);
}

/** Scales `inner` so its largest side is `fit`, centred, foot on y = 0. */
function standUp(
	kit: StageKit,
	inner: Three.Object3D,
	fit: number
): Three.Group {
	const { THREE } = kit;
	inner.updateMatrixWorld(true);
	const precise = inner.userData.precise === true;
	const bounds = new THREE.Box3().setFromObject(inner, precise);
	const size = bounds.getSize(new THREE.Vector3());
	const largest = Math.max(size.x, size.y, size.z);
	const scale = largest > 0 ? fit / largest : 1;
	const middle = bounds.getCenter(new THREE.Vector3());
	const holder = new THREE.Group();
	holder.add(inner);
	inner.position.sub(new THREE.Vector3(middle.x, bounds.min.y, middle.z));
	holder.scale.setScalar(scale);
	const group = new THREE.Group();
	group.add(holder);
	return group;
}

async function buildObject(
	kit: StageKit,
	reward: GiftReward
): Promise<{ object: Three.Group; shared: boolean }> {
	if (reward.kind === "token") {
		return {
			object: standUp(kit, await buildToken(kit, reward.token), FIT.token),
			shared: false,
		};
	}
	if (reward.kind === "model") {
		try {
			const gltf = await loadModel(kit, reward.model);
			return {
				object: standUp(kit, modelCopy(kit, gltf), FIT.model),
				shared: true,
			};
		} catch {
			// No model at that path: the card shows the art instead.
		}
	}
	const card = await buildCard(kit, {
		image: reward.image,
		mark: reward.kind === "card" ? reward.mark : "item",
		name: reward.name,
		quality: reward.quality,
	});
	return { object: standUp(kit, card, FIT.card), shared: false };
}

/** The reward, ready to put over the box. */
export async function buildReward(
	kit: StageKit,
	reward: GiftReward
): Promise<RewardMesh> {
	const { object, shared } = await buildObject(kit, reward);
	const materials: { base: boolean; material: Three.Material }[] = [];
	const geometries: Three.BufferGeometry[] = [];
	object.traverse((node) => {
		if ((node as Partial<Three.Mesh>).isMesh !== true) {
			return;
		}
		const mesh = node as Three.Mesh;
		geometries.push(mesh.geometry);
		const list = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
		for (const material of list) {
			materials.push({ base: material.transparent, material });
		}
	});
	let shown = -1;
	return {
		dispose: () => {
			for (const { material } of materials) {
				// A shared GLB keeps its textures for the next copy.
				if (!shared) {
					for (const value of Object.values(material)) {
						if ((value as Partial<Three.Texture> | null)?.isTexture) {
							(value as Three.Texture).dispose();
						}
					}
				}
				material.dispose();
			}
			if (!shared) {
				for (const geometry of geometries) {
					geometry.dispose();
				}
			}
		},
		group: object,
		setOpacity: (opacity) => {
			if (Math.abs(opacity - shown) < 1e-3) {
				return;
			}
			shown = opacity;
			for (const { base, material } of materials) {
				const transparent = base || opacity < 0.999;
				if (material.transparent !== transparent) {
					material.transparent = transparent;
					material.needsUpdate = true;
				}
				material.opacity = opacity;
			}
			object.visible = opacity > 0.001;
		},
	};
}
