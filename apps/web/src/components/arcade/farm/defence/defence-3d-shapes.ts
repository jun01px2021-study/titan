/**
 * Farm defence in 3D: TF2's models as shapes that can be drawn many times over
 * in one go. A model (or several pieces of it) is baked as it stands into one
 * geometry per material; a crowd then draws every copy of it with one draw
 * call per material, so a full field stays light on a phone.
 *
 * A sentry's gun is baked apart from its legs, so it can turn.
 */
import type { StageKit } from "@hype/tf-stage";
import type * as Three from "three";

import { disposeClone, type FarmModels } from "../farm-3d-models";
import type { FarmPiece } from "../farm-3d-spec";
import { HIDDEN_PARTS, SOLID_PARTS } from "./defence-3d-spec";

type Kit = typeof Three;

export interface ShapePart {
	geometry: Three.BufferGeometry;
	material: Three.Material;
}

export interface Shape {
	/** The part that turns to its target and the point it turns round. */
	head: { parts: readonly ShapePart[]; pivot: Three.Vector3 } | null;
	parts: readonly ShapePart[];
}

/** The numbers of one geometry while it is put together. */
interface Loose {
	index: number[];
	normal: number[];
	position: number[];
	uv: number[];
}

const isMesh = (node: Three.Object3D): node is Three.Mesh =>
	(node as Partial<Three.Mesh>).isMesh === true;

const isSkinned = (node: Three.Object3D): node is Three.SkinnedMesh =>
	(node as Partial<Three.SkinnedMesh>).isSkinnedMesh === true;

/** Whether the vertex hangs on `bone` or on one under it. */
function hangsOn(
	mesh: Three.SkinnedMesh,
	bones: ReadonlySet<Three.Object3D>,
	vertex: number
): boolean {
	const { skinIndex, skinWeight } = mesh.geometry.attributes;
	if (!(skinIndex && skinWeight)) {
		return false;
	}
	let most = 0;
	let joint = 0;
	for (let i = 0; i < 4; i += 1) {
		const weight = skinWeight.getComponent(vertex, i);
		if (weight > most) {
			most = weight;
			joint = skinIndex.getComponent(vertex, i);
		}
	}
	const bone = mesh.skeleton.bones[joint];
	return bone !== undefined && bones.has(bone);
}

const looseIn = (
	into: Map<Three.Material, Loose>,
	material: Three.Material
): Loose => {
	let loose = into.get(material);
	if (!loose) {
		loose = { index: [], normal: [], position: [], uv: [] };
		into.set(material, loose);
	}
	return loose;
};

/** Copies vertices of `mesh`, as they stand now, into a loose geometry and
 * answers each one's place there. */
function createCopier(THREE: Kit, mesh: Three.Mesh) {
	const { normal, position, uv } = mesh.geometry.attributes;
	const toHere = new THREE.Matrix3().getNormalMatrix(mesh.matrixWorld);
	const at = new THREE.Vector3();
	const way = new THREE.Vector3();
	const foot = new THREE.Vector3();
	const skinned = isSkinned(mesh) ? mesh : null;

	/** The way the vertex faces, once `at` is where the bones have it. */
	const face = (vertex: number) => {
		way.set(0, 1, 0);
		if (!normal) {
			return;
		}
		way.fromBufferAttribute(normal, vertex);
		if (skinned && position) {
			// A normal has no place: the bones move its two ends.
			way.add(foot.fromBufferAttribute(position, vertex));
			skinned.applyBoneTransform(vertex, way);
			way.sub(at);
		}
	};

	return (loose: Loose, vertex: number): number => {
		mesh.getVertexPosition(vertex, at);
		face(vertex);
		at.applyMatrix4(mesh.matrixWorld);
		way.applyMatrix3(toHere).normalize();
		const place = loose.position.length / 3;
		loose.position.push(at.x, at.y, at.z);
		loose.normal.push(way.x, way.y, way.z);
		loose.uv.push(uv?.getX(vertex) ?? 0, uv?.getY(vertex) ?? 0);
		return place;
	};
}

/** The triangles of a mesh that wear one material. */
interface Patch {
	end: number;
	material: Three.Material;
	start: number;
}

/** The parts of `mesh` that show, by material. */
function patchesOf({ geometry, material }: Three.Mesh): Patch[] {
	const list = Array.isArray(material) ? material : [material];
	const count =
		geometry.index?.count ?? geometry.attributes.position?.count ?? 0;
	const groups =
		geometry.groups.length > 0
			? geometry.groups
			: [{ count, materialIndex: 0, start: 0 }];
	const patches: Patch[] = [];
	for (const group of groups) {
		const wears = list[group.materialIndex ?? 0] ?? list[0];
		if (wears && !HIDDEN_PARTS.test(wears.name)) {
			if (SOLID_PARTS.test(wears.name)) {
				wears.transparent = false;
				wears.depthWrite = true;
			}
			patches.push({
				end: Math.min(count, group.start + group.count),
				material: wears,
				start: group.start,
			});
		}
	}
	return patches;
}

/** Adds the triangles of `mesh` as they stand now to `body` and `head`. */
function addMesh(
	THREE: Kit,
	mesh: Three.Mesh,
	body: Map<Three.Material, Loose>,
	head: Map<Three.Material, Loose>,
	turning: ReadonlySet<Three.Object3D>
) {
	const { index } = mesh.geometry;
	const skinned = isSkinned(mesh) ? mesh : null;
	const copy = createCopier(THREE, mesh);
	for (const { end, material, start } of patchesOf(mesh)) {
		const copied = {
			body: new Map<number, number>(),
			head: new Map<number, number>(),
		};
		for (let i = start; i + 2 < end; i += 3) {
			const corners = [i, i + 1, i + 2].map((n) => index?.getX(n) ?? n);
			const turns = skinned && hangsOn(skinned, turning, corners[0] ?? 0);
			const loose = looseIn(turns ? head : body, material);
			const known = turns ? copied.head : copied.body;
			for (const vertex of corners) {
				const place = known.get(vertex) ?? copy(loose, vertex);
				known.set(vertex, place);
				loose.index.push(place);
			}
		}
	}
}

function toParts(THREE: Kit, from: Map<Three.Material, Loose>): ShapePart[] {
	return Array.from(from, ([material, loose]) => {
		const geometry = new THREE.BufferGeometry();
		geometry.setAttribute(
			"position",
			new THREE.Float32BufferAttribute(loose.position, 3)
		);
		geometry.setAttribute(
			"normal",
			new THREE.Float32BufferAttribute(loose.normal, 3)
		);
		geometry.setAttribute("uv", new THREE.Float32BufferAttribute(loose.uv, 2));
		geometry.setIndex(loose.index);
		return { geometry, material };
	});
}

/** Bakes everything under `root` as it stands, in the space round `root`. */
function bake(THREE: Kit, root: Three.Object3D, aims?: string): Shape {
	root.updateMatrixWorld(true);
	const turning = new Set<Three.Object3D>();
	const pivot = new THREE.Vector3();
	if (aims) {
		const bone = root.getObjectByName(aims);
		bone?.getWorldPosition(pivot);
		bone?.traverse((node) => turning.add(node));
	}
	const body = new Map<Three.Material, Loose>();
	const head = new Map<Three.Material, Loose>();
	root.traverse((node) => {
		if (isMesh(node) && !HIDDEN_PARTS.test(node.name)) {
			addMesh(THREE, node, body, head, turning);
		}
	});
	return {
		head: head.size > 0 ? { parts: toParts(THREE, head), pivot } : null,
		parts: toParts(THREE, body),
	};
}

export interface ShapeStock {
	dispose: () => void;
	/** One model at TF2's own size, its middle in the origin: for what flies. */
	loose: (model: string, scale: number, turn?: number) => Promise<Shape>;
	/** These pieces together, each where it stands. */
	pieces: (list: readonly FarmPiece[], aims?: string) => Promise<Shape>;
}

/** Metres in one of TF2's units. */
const UNIT = 0.0254;

export function createShapeStock(
	kit: StageKit,
	models: FarmModels
): ShapeStock {
	const { THREE } = kit;
	const made: Shape[] = [];
	const groups: Three.Object3D[] = [];
	/** Painted copies have materials of their own: one per model and paint. */
	const painted = new Map<string, Three.Group>();
	let gone = false;

	const keep = (shape: Shape): Shape => {
		made.push(shape);
		if (gone) {
			free();
			throw new Error("The scene closed while its models loaded");
		}
		return shape;
	};
	function free() {
		for (const { head, parts } of made.splice(0)) {
			for (const { geometry } of [...parts, ...(head?.parts ?? [])]) {
				geometry.dispose();
			}
		}
		for (const group of groups.splice(0)) {
			disposeClone(group);
		}
	}

	/** The materials the first painted copy of a model got, for the next. */
	function sharePaint(spec: FarmPiece, piece: Three.Group) {
		if (!spec.paint) {
			return;
		}
		const key = `${spec.model}|${spec.paint}`;
		const first = painted.get(key);
		if (!first) {
			painted.set(key, piece);
			groups.push(piece);
			return;
		}
		const from: Three.Material[] = [];
		first.traverse((node) => {
			if (isMesh(node) && !Array.isArray(node.material)) {
				from.push(node.material);
			}
		});
		let next = 0;
		piece.traverse((node) => {
			if (isMesh(node) && !Array.isArray(node.material)) {
				const shared = from[next];
				next += 1;
				if (shared) {
					node.material.dispose();
					node.material = shared;
				}
			}
		});
	}

	return {
		dispose() {
			gone = true;
			free();
		},
		async loose(model, scale, turn = 0) {
			const piece = await models.piece(
				{ at: [0, 0, 0], height: 1, model, turn },
				UNIT * scale
			);
			piece.updateMatrixWorld(true);
			const bounds = new THREE.Box3().setFromObject(piece, true);
			piece.position.sub(bounds.getCenter(new THREE.Vector3()));
			const root = new THREE.Group();
			root.add(piece);
			return keep(bake(THREE, root));
		},
		async pieces(list, aims) {
			const root = new THREE.Group();
			const loaded = await Promise.all(list.map((spec) => models.piece(spec)));
			for (const [index, piece] of loaded.entries()) {
				const spec = list[index];
				if (spec) {
					sharePaint(spec, piece);
				}
				root.add(piece);
			}
			return keep(bake(THREE, root, aims));
		},
	};
}

/** Every copy of one shape that shows this frame. */
export interface Crowd {
	/** One more copy, in this place and (its material's colour times) colour. */
	add: (at: Three.Matrix4, colour?: Three.Color) => void;
	dispose: () => void;
	/** Shows the copies added since `start`. */
	end: () => void;
	start: () => void;
}

export function createCrowd(
	THREE: Kit,
	parent: Three.Object3D,
	parts: readonly ShapePart[],
	most: number,
	shadows: boolean
): Crowd {
	const white = new THREE.Color(0xff_ff_ff);
	const meshes = parts.map(({ geometry, material }) => {
		const mesh = new THREE.InstancedMesh(geometry, material, most);
		mesh.setColorAt(0, white);
		mesh.castShadow = shadows;
		mesh.receiveShadow = shadows;
		mesh.frustumCulled = false;
		mesh.count = 0;
		mesh.visible = false;
		parent.add(mesh);
		return mesh;
	});
	let count = 0;
	return {
		add(at, colour = white) {
			if (count >= most) {
				return;
			}
			for (const mesh of meshes) {
				mesh.setMatrixAt(count, at);
				mesh.setColorAt(count, colour);
			}
			count += 1;
		},
		dispose() {
			for (const mesh of meshes) {
				mesh.removeFromParent();
				mesh.dispose();
			}
		},
		end() {
			for (const mesh of meshes) {
				mesh.count = count;
				mesh.visible = count > 0;
				if (count > 0) {
					mesh.instanceMatrix.needsUpdate = true;
					if (mesh.instanceColor) {
						mesh.instanceColor.needsUpdate = true;
					}
				}
			}
		},
		start() {
			count = 0;
		},
	};
}
