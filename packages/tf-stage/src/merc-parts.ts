// Everything one merc is built from (merc-build.ts), loaded side by side: his
// body, his stand poses, his team's skin and the animation of his act.

import type { GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";

import { actClip } from "./act-clip";
import { createClipLibrary } from "./clips";
import { withDances } from "./dance-file";
import type { MercPose } from "./merc-build";
import type { MercRobot, MercSpec } from "./merc-spec";
import type { StageCore } from "./stage-core";
import { fetchStances, type Stances, stanceFor } from "./stance";

export function createMercParts(core: StageCore) {
	const { base, kit, load } = core;
	const library = withDances(
		kit.THREE,
		createClipLibrary(base, load, core.classModel),
		core.classModel
	);

	/** The model to build him from. A robot has no clips of its own to stand
	 * in, so one without a stand pose, like one that did not load, is the
	 * class himself. */
	async function bodyOf(
		{ cls, robot }: MercSpec,
		posed: () => Promise<boolean>
	): Promise<{ gltf: GLTF; robot: MercRobot | null }> {
		if (robot) {
			const [gltf, stands] = await Promise.all([
				core.robotModel(cls, robot.giant).catch(() => null),
				posed(),
			]);
			if (gltf && stands) {
				return { gltf, robot };
			}
		}
		return { gltf: await core.classModel(cls), robot: null };
	}

	return {
		library,
		load(spec: MercSpec, pose: MercPose) {
			const stances = fetchStances(base, spec.cls).catch(
				(): Stances | null => null
			);
			const act = spec.act
				? actClip(kit.THREE, library, spec.cls, spec.act)
				: Promise.resolve(null);
			const posed = async () => {
				const stands = await stances;
				return Boolean((await act) ?? (stands && stanceFor(stands, pose)));
			};
			return Promise.all([
				bodyOf(spec, posed),
				stances,
				core.skins.skin(spec.team ?? "red"),
				act,
			]);
		},
	};
}
