/**
 * Titan Farm in 3D: TF2's models, loaded once each and placed as copies.
 * The GLB loader and its cache, TF2's surfaces, a field cut down to its
 * patch, a painted copy, and one piece of farm-3d-spec.ts scaled to its
 * height on its mark.
 */

import {
	cloneSurface,
	itemModelUrl,
	type StageKit,
	tfSurface,
} from "@hype/tf-stage";
import type * as Three from "three";
import type { GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import type { FarmPiece } from "./farm-3d-spec";

const DEG = Math.PI / 180;

/** TF2's surfaces, as every 3D scene draws them (tfSurface), with cut-out
 * leaves seen from both sides. Once per loaded model: its copies share it. */
function tfLook(THREE: typeof Three, root: Three.Object3D) {
	root.traverse((node) => {
		const mesh = node as Three.Mesh;
		if ((node as Partial<Three.Mesh>).isMesh !== true) {
			return;
		}
		mesh.castShadow = true;
		mesh.receiveShadow = true;
		const list = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
		for (const material of list) {
			tfSurface(THREE, material);
			if (material.userData.rn_alpha === "test") {
				material.side = THREE.DoubleSide;
			}
		}
	});
}

/** The parts (runs of joined triangles) of an indexed mesh. */
function meshParts(geometry: Three.BufferGeometry): number[][] {
	const { index } = geometry;
	if (!index) {
		return [];
	}
	const { count } = geometry.attributes.position;
	const up = Array.from({ length: count }, (_, i) => i);
	const top = (i: number): number => {
		let at = i;
		while (up[at] !== at) {
			const next = up[up[at] ?? at] ?? at;
			up[at] = next;
			at = next;
		}
		return at;
	};
	for (let i = 0; i < index.count; i += 3) {
		const a = top(index.getX(i));
		up[top(index.getX(i + 1))] = a;
		up[top(index.getX(i + 2))] = a;
	}
	const parts = new Map<number, number[]>();
	for (let i = 0; i < index.count; i += 3) {
		const key = top(index.getX(i));
		const list = parts.get(key) ?? [];
		list.push(index.getX(i), index.getX(i + 1), index.getX(i + 2));
		parts.set(key, list);
	}
	return [...parts.values()];
}

/** Keeps only the plants of a field model inside the patch. Each kept mesh
 * gets its own geometry (userData.own). */
function keepPatch(
	THREE: typeof Three,
	root: Three.Object3D,
	patch: NonNullable<FarmPiece["patch"]>
) {
	root.updateMatrixWorld(true);
	const [width, depth] = patch.size;
	const middle = { x: patch.at[0], z: patch.at[1] };
	const point = new THREE.Vector3();
	root.traverse((node) => {
		const mesh = node as Three.Mesh;
		if ((node as Partial<Three.Mesh>).isMesh !== true) {
			return;
		}
		const source = mesh.geometry;
		const { position } = source.attributes;
		if (!position || source.groups.length > 1) {
			return;
		}
		const kept: number[] = [];
		for (const part of meshParts(source)) {
			const sum = new THREE.Vector3();
			for (const vertex of part) {
				sum.add(point.fromBufferAttribute(position, vertex));
			}
			sum.divideScalar(part.length).applyMatrix4(mesh.matrixWorld);
			if (
				Math.abs(sum.x - middle.x) <= width / 2 &&
				Math.abs(sum.z - middle.z) <= depth / 2
			) {
				kept.push(...part);
			}
		}
		const geometry = new THREE.BufferGeometry();
		for (const [name, attribute] of Object.entries(source.attributes)) {
			geometry.setAttribute(name, attribute);
		}
		geometry.setIndex(kept);
		// Its bounds are the kept plants', not the whole field's.
		const bounds = new THREE.Box3();
		for (const vertex of kept) {
			bounds.expandByPoint(point.fromBufferAttribute(position, vertex));
		}
		geometry.boundingBox = bounds;
		geometry.boundingSphere = bounds.getBoundingSphere(new THREE.Sphere());
		mesh.geometry = geometry;
		mesh.userData.own = true;
	});
}

function disposeTree(root: Three.Object3D) {
	root.traverse((node) => {
		const mesh = node as Three.Mesh;
		if ((node as Partial<Three.Mesh>).isMesh !== true) {
			return;
		}
		mesh.geometry.dispose();
		const list = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
		for (const material of list) {
			for (const value of Object.values(material)) {
				if (value && typeof value === "object" && "isTexture" in value) {
					(value as Three.Texture).dispose();
				}
			}
			material.dispose();
		}
	});
}

/** Paints a copy's own materials (userData.ownMaterial), not its model's. */
function paintCopy(THREE: typeof Three, root: Three.Object3D, paint: string) {
	const colour = new THREE.Color(paint);
	root.traverse((node) => {
		const mesh = node as Three.Mesh;
		if ((node as Partial<Three.Mesh>).isMesh !== true) {
			return;
		}
		const paintOne = (material: Three.Material) => {
			const copy = cloneSurface(material) as Three.MeshStandardMaterial;
			// Doubled: the paint lands on a dark metal texture, as TF2's
			// team colour does, so it reads as the colour and not its shadow.
			copy.color.multiply(colour).multiplyScalar(2);
			return copy;
		};
		mesh.material = Array.isArray(mesh.material)
			? mesh.material.map(paintOne)
			: paintOne(mesh.material);
		mesh.userData.ownMaterial = true;
	});
}

/** A clone shares geometry and textures with its model: drop only it and
 * what a patch or a paint made for it. */
export function disposeClone(node: Three.Object3D) {
	node.removeFromParent();
	node.traverse((child) => {
		const mesh = child as Three.Mesh;
		if (child.userData.own === true) {
			mesh.geometry.dispose();
		}
		if (child.userData.ownMaterial === true) {
			const list = Array.isArray(mesh.material)
				? mesh.material
				: [mesh.material];
			for (const material of list) {
				material.dispose();
			}
		}
	});
}

export interface FarmModels {
	/** Drops every loaded model's geometry and textures. */
	dispose: () => void;
	/** Loads a GLB as is (the maps use it too). */
	load: (
		url: string,
		onProgress?: (event: ProgressEvent) => void
	) => Promise<GLTF>;
	/** A TF2 model by its path, loaded once. */
	model: (path: string) => Promise<GLTF>;
	/** One piece, scaled to its height, foot on its mark. */
	piece: (spec: FarmPiece, scaleOverride?: number) => Promise<Three.Group>;
}

export function createFarmModels(kit: StageKit, base: string): FarmModels {
	const { GLTFLoader, MeshoptDecoder, THREE } = kit;
	const loader = new GLTFLoader();
	loader.setMeshoptDecoder(MeshoptDecoder);
	// GLB textures load as <img> (blob: images are allowed, connections not).
	loader.register((parser) => {
		parser.textureLoader = new THREE.TextureLoader(parser.options.manager);
		return { name: "TITAN_img_textures" };
	});
	const load = (url: string, onProgress?: (event: ProgressEvent) => void) =>
		loader.loadAsync(url, onProgress);
	const models = new Map<string, Promise<GLTF>>();
	const model = (path: string) => {
		let hit = models.get(path);
		if (!hit) {
			hit = load(itemModelUrl(base, path)).then((gltf) => {
				tfLook(THREE, gltf.scene);
				return gltf;
			});
			hit.catch(() => models.delete(path));
			models.set(path, hit);
		}
		return hit;
	};

	async function piece(spec: FarmPiece, scaleOverride?: number) {
		const gltf = await model(spec.model);
		// Skinned models (the sentry, the rocket) need their bones copied too.
		const inner = kit.cloneSkinned(gltf.scene);
		if (spec.patch) {
			keepPatch(THREE, inner, spec.patch);
		}
		if (spec.paint) {
			paintCopy(THREE, inner, spec.paint);
		}
		// Skinned models (the items: the sentry, the rocket, the medkit, the
		// food, the crit bolt) come over lying on their backs, Source's up
		// along z, and are measured vertex by vertex as their bones pose them.
		let skinned = false;
		inner.traverse((node) => {
			skinned ||= (node as Partial<Three.SkinnedMesh>).isSkinnedMesh === true;
		});
		const upright = new THREE.Group();
		upright.add(inner);
		if (skinned) {
			upright.rotation.x = -Math.PI / 2;
		}
		const turned = new THREE.Group();
		turned.add(upright);
		turned.rotation.set(
			(spec.tilt?.[0] ?? 0) * DEG,
			(spec.turn ?? 0) * DEG,
			(spec.tilt?.[1] ?? 0) * DEG,
			"YXZ"
		);
		turned.updateMatrixWorld(true);
		const bounds = new THREE.Box3().setFromObject(turned, skinned);
		const size = bounds.getSize(new THREE.Vector3());
		const scale = scaleOverride ?? (size.y > 0 ? spec.height / size.y : 1);
		const middle = bounds.getCenter(new THREE.Vector3());
		const holder = new THREE.Group();
		holder.add(turned);
		turned.position.set(-middle.x, -bounds.min.y, -middle.z);
		const most = spec.width ?? Number.POSITIVE_INFINITY;
		holder.scale.set(
			Math.min(scale, most / (size.x || 1)),
			scale,
			Math.min(scale, most / (size.z || 1))
		);
		holder.position.set(...spec.at);
		return holder;
	}

	return {
		dispose() {
			for (const pending of models.values()) {
				pending.then((gltf) => disposeTree(gltf.scene)).catch(() => undefined);
			}
		},
		load,
		model,
		piece,
	};
}
