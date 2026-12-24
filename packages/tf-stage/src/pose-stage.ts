// Many poses drawn one after the other on one canvas, for pictures of them:
// the moments of an act, each on its own, with the figure filling the square.
// No clock and no floor: the page asks for a moment and copies the canvas.
//
//   const stage = await createPoseStage(canvas, 288);
//   const take = await stage.take(spec, (seconds) => [0, 0.5]);
//   take?.draw(0.5); // on the canvas now
//   stage.dispose();

import { CLASS_HEIGHTS, CLASS_YAW, STAGE_YAW } from "./classes";
import { bestYaw, fillFrame } from "./fill-frame";
import { actOf } from "./merc-act";
import { type BuiltMerc, buildMerc } from "./merc-build";
import { FOV } from "./merc-camera";
import { createMercParts } from "./merc-parts";
import type { MercSpec } from "./merc-spec";
import { createStageCore, type StageCoreOptions } from "./stage-core";
import { eachMesh } from "./tree";

export interface PoseTake {
	/** Draws him at a part of the act, 0 to 1 of its length; a held act is
	 * always at its own moment. Copy the canvas before anything else runs. */
	draw: (part: number) => void;
	/** The parts that were asked for. */
	parts: readonly number[];
	/** How long the act is; 0 for a held one. */
	seconds: number;
}

export interface PoseStage {
	dispose: () => void;
	/**
	 * Stands him there in his act. `partsOf` says from its length which parts of
	 * it will be drawn: all of them fit the picture. Null when he has no such
	 * act. One take at a time: the next one ends this one.
	 */
	take: (
		spec: MercSpec,
		partsOf: (seconds: number) => readonly number[]
	) => Promise<PoseTake | null>;
}

/** Dressed figures kept for the next pose: building one takes the longest. */
const KEPT = 3;

export async function createPoseStage(
	canvas: HTMLCanvasElement,
	/** The side of the square, in pixels. */
	size: number,
	options: StageCoreOptions = {}
): Promise<PoseStage> {
	const core = await createStageCore(canvas, FOV, {
		...options,
		preserveDrawingBuffer: true,
	});
	const { base, camera, kit, load, renderer, scene } = core;
	renderer.setPixelRatio(1);
	renderer.setSize(size, size, false);
	camera.aspect = 1;
	camera.updateProjectionMatrix();
	const turntable = new kit.THREE.Group();
	scene.add(turntable);
	const parts = createMercParts(core);
	/** By class, team and items; the last used at the end. */
	const kept = new Map<string, BuiltMerc>();

	/** The figure in his act, built or taken from the kept ones. */
	async function dressed(spec: MercSpec): Promise<BuiltMerc | null> {
		const [{ gltf }, stances, skin, loaded] = await parts.load(spec, "idle");
		const act = actOf(spec.act, loaded, false);
		if (!act) {
			return null;
		}
		const key = JSON.stringify([spec.cls, spec.team, spec.items]);
		let built = kept.get(key);
		if (built) {
			kept.delete(key);
			built.pose("idle", act);
		} else {
			built = await buildMerc({
				act,
				base,
				gltf,
				items: (spec.items ?? []).map((item) =>
					typeof item === "string" ? { model: item } : item
				),
				kit,
				load,
				pose: "idle",
				reducedMotion: true,
				skin,
				stances,
			});
			// He is always in the picture, also where a clip takes him far from
			// the spot three.js measured him on.
			eachMesh(built.root, (mesh) => {
				mesh.frustumCulled = false;
			});
		}
		kept.set(key, built);
		const [oldest] = kept;
		if (oldest && kept.size > KEPT) {
			kept.delete(oldest[0]);
			oldest[1].release();
		}
		return built;
	}

	return {
		dispose() {
			for (const built of kept.values()) {
				built.release();
			}
			kept.clear();
			core.dispose();
		},
		async take(spec, partsOf) {
			const built = await dressed(spec);
			if (!built) {
				return null;
			}
			turntable.clear();
			turntable.add(built.root);
			const seconds = built.seconds();
			const shown = partsOf(seconds);
			const points = built.reach(shown);
			const yaw = spec.yaw ?? bestYaw(points, CLASS_YAW[spec.cls] ?? STAGE_YAW);
			const at = fillFrame(points, yaw, FOV);
			if (!at) {
				return null;
			}
			const scale =
				built.height > 0 ? CLASS_HEIGHTS[spec.cls] / built.height : 1;
			turntable.scale.setScalar(scale);
			turntable.rotation.y = yaw;
			camera.position.set(at[0] * scale, at[1] * scale, at[2] * scale);
			camera.rotation.set(0, 0, 0);
			return {
				draw(part) {
					if (seconds > 0) {
						built.seek(part * seconds);
					}
					renderer.render(scene, camera);
				},
				parts: shown,
				seconds,
			};
		},
	};
}
