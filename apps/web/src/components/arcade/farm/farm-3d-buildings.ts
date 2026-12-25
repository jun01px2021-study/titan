/**
 * Titan Farm in 3D: puts up the buildings a farm has (farm-3d-buildings-spec.ts)
 * and takes down the ones it has not, with the greenhouse's glass and the
 * sprinklers' water. Each one is loaded when a farm first shows it, so a farm
 * without buildings loads nothing for them.
 */
import {
	type FarmBuildingId,
	ownedBuildings,
} from "@hype/contracts/farm-buildings";
import type { StageKit } from "@hype/tf-stage";
import type * as Three from "three";
import {
	FARM_SITES,
	type FarmPane,
	SPRAY_DROPS,
	sprayDrop,
} from "./farm-3d-buildings-spec";
import { disposeClone, type FarmModels } from "./farm-3d-models";

const DEG = Math.PI / 180;

export interface FarmBuildings {
	/** Moves the water on to `t` seconds. */
	animate: (t: number) => void;
	dispose: () => void;
	/** Shows exactly these buildings; resolves when they stand. */
	set: (ids: readonly string[]) => Promise<void>;
	/** Puts every building on the ground again (another map has another floor). */
	settle: () => void;
}

export function createFarmBuildings(
	{ THREE }: StageKit,
	models: FarmModels,
	{
		farm,
		groundOf,
	}: {
		farm: Three.Object3D;
		/** The ground's height at a place in bed space, metres. */
		groundOf: (x: number, z: number) => number;
	}
): FarmBuildings {
	const glass = new THREE.MeshStandardMaterial({
		color: 0xbf_e6_dc,
		depthWrite: false,
		opacity: 0.32,
		roughness: 0.15,
		side: THREE.DoubleSide,
		transparent: true,
	});
	const water = new THREE.PointsMaterial({
		color: 0xd8_f0_fa,
		depthWrite: false,
		opacity: 0.75,
		size: 0.03,
		transparent: true,
	});
	const up = new Map<FarmBuildingId, Three.Group>();
	const sprays = new Map<Three.Object3D, readonly Three.Points[]>();
	let wanted: readonly FarmBuildingId[] = [];
	let gone = false;

	function pane({ at, size, tilt = 0, turn = 0 }: FarmPane) {
		const mesh = new THREE.Mesh(new THREE.PlaneGeometry(...size), glass);
		mesh.position.set(...at);
		mesh.rotation.set(tilt * DEG, turn * DEG, 0, "YXZ");
		// Its geometry is this pane's own: disposeClone drops it.
		mesh.userData.own = true;
		return mesh;
	}

	function spray(at: readonly [number, number, number]) {
		const geometry = new THREE.BufferGeometry();
		geometry.setAttribute(
			"position",
			new THREE.BufferAttribute(new Float32Array(SPRAY_DROPS * 3), 3)
		);
		const points = new THREE.Points(geometry, water);
		points.position.set(...at);
		points.frustumCulled = false;
		points.userData.own = true;
		move(points, 0);
		return points;
	}

	function move(points: Three.Points, t: number) {
		const { position } = points.geometry.attributes;
		if (!position) {
			return;
		}
		for (let i = 0; i < SPRAY_DROPS; i += 1) {
			position.setXYZ(i, ...sprayDrop(i, t));
		}
		position.needsUpdate = true;
	}

	async function build(id: FarmBuildingId): Promise<Three.Group> {
		const spec = FARM_SITES[id];
		const site = new THREE.Group();
		site.name = id;
		site.rotation.y = (spec.turn ?? 0) * DEG;
		const pieces = await Promise.all(
			spec.pieces.map((piece) => models.piece(piece))
		);
		const jets = (spec.sprays ?? []).map(spray);
		site.add(...pieces, ...(spec.panes ?? []).map(pane), ...jets);
		if (jets.length > 0) {
			sprays.set(site, jets);
		}
		return site;
	}

	function drop(site: Three.Group) {
		sprays.delete(site);
		disposeClone(site);
	}

	function stand(id: FarmBuildingId, site: Three.Group) {
		const [x, z] = FARM_SITES[id].at;
		site.position.set(x, groundOf(x, z), z);
	}

	return {
		animate(t) {
			for (const jets of sprays.values()) {
				for (const jet of jets) {
					move(jet, t);
				}
			}
		},
		dispose() {
			gone = true;
			for (const site of up.values()) {
				drop(site);
			}
			up.clear();
			glass.dispose();
			water.dispose();
		},
		async set(ids) {
			wanted = ownedBuildings(ids);
			for (const [id, site] of up) {
				if (!wanted.includes(id)) {
					up.delete(id);
					drop(site);
				}
			}
			await Promise.all(
				wanted
					.filter((id) => !up.has(id))
					.map(async (id) => {
						const site = await build(id);
						// The farm may have changed, or gone, while it loaded.
						if (gone || up.has(id) || !wanted.includes(id)) {
							drop(site);
							return;
						}
						up.set(id, site);
						stand(id, site);
						farm.add(site);
					})
			);
		},
		settle() {
			for (const [id, site] of up) {
				stand(id, site);
			}
		},
	};
}
