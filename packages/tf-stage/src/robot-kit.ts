// TF2's Mann vs. Machine robots for a scene that has many of them: each kind
// is loaded and dressed once (a mould), and every robot of that kind is a
// copy with bones of its own that shares the mould's shapes and pictures.
// buildMerc is for one figure in the middle of a stage; this is for a crowd.

import type { TfClass } from "@hype/tf-equipped";
import type * as Three from "three";
import type { GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";

import { robotModelUrl } from "./assets";
import { promiseCache } from "./cache";
import { createClipLibrary } from "./clips";
import { HELD_MARK, noteRestPose, putOn } from "./dress";
import type { StageKit } from "./kit";
import { tameMetal } from "./materials";
import { createPoser, type PoseLayer } from "./poser";
import type { TeamId } from "./team";
import { createTeamSkins } from "./team-skins";
import { disposeTree, drawnBounds, eachMesh } from "./tree";

/** Metres in one of TF2's units. */
const UNIT = 0.0254;

export interface RobotSpec {
	/** TF2's animations it plays, by name; the first one is how it stands. */
	clips: readonly string[];
	cls: TfClass;
	/** The giant's own model, for a class that has one. */
	giant: boolean;
	team: TeamId;
	/** The weapon in its hands, by TF2 model path; null for empty hands. */
	weapon: string | null;
}

/** One robot: a copy of its mould. Its foot is at `root`'s origin and it
 * faces +z, in metres at TF2's own size. */
export interface StageRobot {
	/** What it is drawn with, for a scene that recolours it. */
	meshes: readonly Three.Mesh[];
	pose: (layers: readonly PoseLayer[]) => void;
	root: Three.Group;
}

export interface RobotMould {
	/** The clips of the spec the class has. */
	clips: ReadonlyMap<string, Three.AnimationClip>;
	/** How tall it stands, in metres. */
	height: number;
	make: () => StageRobot;
}

export interface RobotKit {
	/** Frees every mould. Its robots must be out of the scene by then. */
	dispose: () => void;
	/** The mould of this robot, loaded on the first ask. */
	mould: (spec: RobotSpec) => Promise<RobotMould>;
}

const meshesOf = (root: Three.Object3D): Three.Mesh[] => {
	const found: Three.Mesh[] = [];
	eachMesh(root, (mesh) => found.push(mesh));
	return found;
};

/** Where its soles and the top of its head are as it stands now, in the
 * model's own units; the weapon it holds does not count. */
function reachOf(THREE: typeof Three, root: Three.Object3D) {
	root.updateMatrixWorld(true);
	const body = new THREE.Box3();
	for (const mesh of meshesOf(root)) {
		if (!mesh.userData[HELD_MARK]) {
			body.union(drawnBounds(THREE, mesh));
		}
	}
	return { feet: body.min.y, top: body.max.y };
}

export function createRobotKit(
	kit: StageKit,
	base: string,
	load: (url: string) => Promise<GLTF>
): RobotKit {
	const { THREE, cloneSkinned } = kit;
	const files = promiseCache(load);
	const skins = createTeamSkins(kit, base);
	const library = createClipLibrary(base, files.get, (cls) =>
		files.get(robotModelUrl(base, cls as TfClass, false))
	);
	const dressed: Three.Object3D[] = [];
	const moulds = new Map<string, Promise<RobotMould>>();
	let gone = false;

	async function build(spec: RobotSpec): Promise<RobotMould> {
		const [gltf, skin, ...loaded] = await Promise.all([
			files.get(robotModelUrl(base, spec.cls, spec.giant)),
			skins.skin(spec.team),
			...spec.clips.map((name) => library.clip(spec.cls, name)),
		]);
		const model = cloneSkinned(gltf.scene);
		noteRestPose(model);
		await skin?.wearBody(model);
		// The weapon is loaded for this mould alone: putOn changes it in place.
		await putOn(
			THREE,
			load,
			base,
			model,
			spec.weapon ? [{ held: true, model: spec.weapon }] : [],
			skin
		);
		tameMetal(model);
		if (gone) {
			disposeTree(THREE, model);
			throw new Error("The scene closed while its robots loaded");
		}
		dressed.push(model);
		const clips = new Map<string, Three.AnimationClip>();
		for (const entry of loaded) {
			if (entry) {
				clips.set(entry.info.name, entry.clip);
			}
		}

		const make = (): StageRobot => {
			const copy = cloneSkinned(model);
			const root = new THREE.Group();
			root.add(copy);
			copy.scale.setScalar(UNIT);
			const poser = createPoser(THREE, copy);
			return { meshes: meshesOf(copy), pose: poser.pose, root };
		};

		// Measured once, as it stands in its first clip.
		const probe = make();
		const [first] = clips.values();
		if (first) {
			probe.pose([{ clip: first, time: 0, weight: 1 }]);
		}
		const { feet, top } = reachOf(THREE, probe.root);
		return {
			clips,
			height: top - feet,
			make() {
				const robot = make();
				robot.root.children[0]?.position.setY(-feet);
				return robot;
			},
		};
	}

	return {
		dispose() {
			gone = true;
			for (const model of dressed.splice(0)) {
				disposeTree(THREE, model);
			}
			skins.dispose();
		},
		mould(spec) {
			const key = JSON.stringify([
				spec.cls,
				spec.giant,
				spec.team,
				spec.weapon,
				spec.clips,
			]);
			let hit = moulds.get(key);
			if (!hit) {
				hit = build(spec);
				hit.catch(() => moulds.delete(key));
				moulds.set(key, hit);
			}
			return hit;
		},
	};
}
