/**
 * Titan Farm in 3D: the row of beds. The picked bed stands in the middle,
 * where the page's plot box is; the others stand beside it in order. Picking
 * another bed rolls the row along until that one is in the middle, so the
 * camera and everything the page draws over the plot stay where they are.
 * Only the beds near the middle are drawn, on the map's own floor.
 */

import type { StageKit } from "@hype/tf-stage";
import type * as Three from "three";
import {
	createBedParts,
	createFarmBed,
	createFarmCrop,
	type FarmBed,
	type FarmCrop,
} from "./farm-3d-crop";
import { clamp01, cropPose, type Moments, wetness } from "./farm-3d-fx";
import type { FarmModels } from "./farm-3d-models";
import { FARM_ROW, rowSlots } from "./farm-3d-spec";
import type { FarmStage } from "./farm-art-crops";

const DEG = Math.PI / 180;
/** How fast the row closes in on its place, a second. */
const ROLL = 9;
const AT_REST = 0.002;
const NO_MOMENTS: Moments = { drink: null, pop: null, pour: null, wet: null };

/** One bed as the farm shows it. */
export interface FarmRowBed {
	crop: { id: string } | null;
	ripe: boolean;
	/** The soil's tier (contracts/farm-land). */
	soil: number;
	stage: FarmStage;
}

interface Slot {
	bed: FarmBed;
	crop: FarmCrop;
	ripe: boolean;
	root: Three.Group;
}

export interface FarmRow {
	/** Moves every bed and crop on to this frame. */
	animate: (options: {
		dt: number;
		moments: Moments;
		still: boolean;
		t: number;
	}) => void;
	dispose: () => void;
	/** The crate's height, metres. */
	height: number;
	/** Whether the row is on its way to another bed. */
	rolling: () => boolean;
	/** Shows these beds with bed `picked` (from 1) in the middle. */
	set: (beds: readonly FarmRowBed[], picked: number) => Promise<void>;
	/** The floor's height over the farm's own at each place of `rowSlots`. */
	settle: (heights: readonly number[]) => void;
	/** The soil's height in a tray, metres. */
	soilY: number;
}

export async function createFarmRow(
	kit: StageKit,
	models: FarmModels,
	options: { farm: Three.Group; soil: string }
): Promise<FarmRow> {
	const { THREE } = kit;
	const row = new THREE.Group();
	options.farm.add(row);
	const parts = await createBedParts(kit, options.soil);
	const slots: Slot[] = [];
	const places = rowSlots();
	let floor: readonly number[] = places.map(() => 0);
	let middle = 0;
	let at = 0;
	let placed = false;

	async function addSlot(): Promise<Slot> {
		const root = new THREE.Group();
		const bed = await createFarmBed(kit, models, { farm: root, parts });
		const crop = createFarmCrop(kit, models, { farm: root, soilY: bed.soilY });
		return { bed, crop, ripe: false, root };
	}

	const first = await addSlot();
	slots.push(first);
	row.add(first.root);

	/** The floor's height at `x` metres from the middle. */
	function floorAt(x: number): number {
		const reach = (places.length - 1) / 2;
		const place = Math.min(
			places.length - 1,
			Math.max(0, x / FARM_ROW.apart + reach)
		);
		const low = Math.floor(place);
		const from = floor[low] ?? 0;
		return from + ((floor[low + 1] ?? from) - from) * (place - low);
	}

	return {
		animate({ dt, moments, still, t }) {
			at = still ? middle : at + (middle - at) * Math.min(1, dt * ROLL);
			if (Math.abs(middle - at) < AT_REST) {
				at = middle;
			}
			for (const [index, slot] of slots.entries()) {
				const away = index - at;
				const x = away * FARM_ROW.apart;
				slot.root.visible = Math.abs(away) <= FARM_ROW.reach + 0.5;
				slot.root.position.set(x, floorAt(x), 0);
				const mine = index === middle ? moments : NO_MOMENTS;
				// A pop out of the earth, a drink, a ripe bounce, a sway from the
				// foot, each bed a little after the one before it.
				const pose = still
					? { lift: 0, sx: 1, sy: 1 }
					: cropPose(mine, slot.ripe, t + index * 0.37);
				slot.crop.root.scale.set(pose.sx, pose.sy, pose.sx);
				slot.crop.body.position.y = pose.lift;
				slot.crop.body.rotation.z = still
					? 0
					: Math.sin((t / 5.5 + index * 0.13) * Math.PI * 2) * 1.2 * DEG;
				// The soil darkens after a watering and dries.
				slot.bed.wet(clamp01(mine.wet === null ? 0 : wetness(mine.wet)));
			}
		},
		dispose() {
			for (const slot of slots) {
				slot.bed.dispose();
			}
			parts.dispose();
		},
		height: first.bed.height,
		rolling: () => at !== middle,
		async set(beds, picked) {
			middle = Math.max(0, picked - 1);
			if (!placed) {
				placed = true;
				at = middle;
			}
			while (slots.length < beds.length) {
				// biome-ignore lint/performance/noAwaitInLoops: the crate is loaded by now, and the row keeps its order
				const slot = await addSlot();
				slots.push(slot);
				row.add(slot.root);
			}
			await Promise.all(
				beds.map(async (bed, index) => {
					const slot = slots[index];
					if (!slot) {
						return;
					}
					slot.ripe = bed.ripe;
					await Promise.all([
						slot.crop.set(bed.crop?.id ?? null, bed.stage),
						slot.bed.setSoil(bed.soil),
					]);
				})
			);
		},
		settle(heights) {
			floor = heights;
		},
		soilY: first.bed.soilY,
	};
}
