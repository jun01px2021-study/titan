// The gathering's group photo (#1354): one play stage (@hype/tf-stage) with
// every guest as a real TF2 merc, standing in rows on snowy risers like a
// team photo, tallest classes at the back, each turned to the camera. The
// camera sways slowly and follows a sideways drag; a guest cheers when their
// name is pressed, and now and then on their own. Name tags are DOM, placed
// each frame from the heads `frame` answers (group-scene.tsx). The page
// loads this module on demand, so three.js stays out of its first bundle.

import {
	CLASS_HEIGHTS,
	createPlayStage,
	type ItemPick,
	loadStageKit,
	type PlayMerc,
	type TfClass,
} from "@hype/tf-stage";

import { buildGroupSet, type GroupSet } from "./group-set";
import { cheerClip, standClip, type Team } from "./guest-look";

export interface Guest {
	cls: TfClass;
	cosmetics: readonly ItemPick[];
	key: string;
	team: Team;
}

/** Where a guest's name tag goes, in CSS pixels of the canvas. */
export interface Head {
	/** Cheering now: the page shows his name while he does. */
	cheering: boolean;
	key: string;
	shown: boolean;
	/** How tall the guest stands in the picture (CSS pixels). */
	tall: number;
	x: number;
	y: number;
}

export interface GroupWorld {
	/** Stands a guest at their mark once their merc has loaded. */
	add: (guest: Guest) => Promise<void>;
	cheer: (key: string) => void;
	dispose: () => void;
	/** Turns the camera by a sideways drag (pixels). */
	drag: (dx: number) => void;
	/** Draws one frame; `calm` holds the sway, snow and cheers. */
	frame: (dt: number, calm: boolean) => Head[];
	resize: (width: number, height: number) => void;
}

const FOV = 30;
/** The share of the canvas's height and width the group may fill. */
const FILL = 0.94;
const SPACING = 1.28;
const ROW_DEPTH = 1.45;
const STEP = 0.42;
const PITCH = 0.16;
const SWAY = 0.2;
const DRAG_LIMIT = 0.7;
/** A three-quarter turn, as TF2's loadout stands a merc. */
const TURN = -0.22;
const HEAVY_TURN = -0.5;
const POP = 0.55;
const CHEER_SECONDS = 2.8;
const IDLE_CHEER = 3.2;
/** A merc's height in metres at CLASS_HEIGHTS 1, until he is measured. */
const MERC_METRES = 2.1;

interface Placed {
	born: number;
	cheerUntil: number;
	cls: TfClass;
	height: number;
	key: string;
	merc: PlayMerc | null;
	x: number;
	y: number;
	z: number;
}

/** Guests a row holds, by the canvas's shape, rows kept even: a small group
 * stands a few a row; a big one in at most `rows` rows, the way a whole
 * team stands for its photo. */
function perRow(count: number, aspect: number): number {
	const upright = aspect < 1.25;
	const most = upright ? 5 : 7;
	const rows = upright ? 11 : 7;
	const across = Math.max(most, Math.ceil(count / rows));
	return Math.max(1, Math.ceil(count / Math.ceil(count / across)));
}

/** Looks down a little more on more rows, so the back rows' faces show. */
function pitchFor(rows: number): number {
	return Math.min(0.42, PITCH + Math.max(0, rows - 2) * 0.035);
}

function easeOutBack(k: number): number {
	const c = 1.4;
	return 1 + (c + 1) * (k - 1) ** 3 + c * (k - 1) ** 2;
}

export async function createGroupWorld(
	canvas: HTMLCanvasElement,
	guests: readonly Guest[]
): Promise<GroupWorld> {
	const [stage, kit] = await Promise.all([
		createPlayStage(canvas, { fov: FOV }),
		loadStageKit(),
	]);
	const { camera, THREE } = stage;

	// Tallest first: the back row fills first, the front row keeps the rest.
	const order = [...guests].sort(
		(a, b) => CLASS_HEIGHTS[b.cls] - CLASS_HEIGHTS[a.cls]
	);
	const marks = new Map<string, Placed>(
		order.map((guest) => [
			guest.key,
			{
				born: -1,
				cheerUntil: 0,
				cls: guest.cls,
				height: MERC_METRES * CLASS_HEIGHTS[guest.cls],
				key: guest.key,
				merc: null,
				x: 0,
				y: 0,
				z: 0,
			},
		])
	);
	let set: GroupSet | null = null;
	let across = 0;
	let size = { height: 1, width: 1 };
	let fit = { distance: 12, target: new THREE.Vector3(0, 1.4, 0) };
	let frameBox = { back: 0, half: 1, top: 2.3 };
	let time = 0;
	let dragYaw = 0;
	let pitch = PITCH;
	let nextCheer = IDLE_CHEER;
	let gone = false;

	function placeMerc(placed: Placed) {
		if (!placed.merc) {
			return;
		}
		const { group } = placed.merc;
		group.position.set(placed.x, placed.y, placed.z);
		const turn = placed.cls === "heavy" ? HEAVY_TURN : TURN;
		group.rotation.y = Math.atan2(-placed.x, fit.distance) + turn;
	}

	/** Gives every guest a mark for `count` guests a row, and builds the set. */
	function arrange(count: number) {
		across = count;
		const rows = Math.ceil(order.length / across);
		const lines = Array.from({ length: rows }, (_, r) => -r * ROW_DEPTH);
		pitch = pitchFor(rows);
		for (const [i, guest] of order.entries()) {
			const fromBack = Math.floor(i / across);
			const row = rows - 1 - fromBack;
			const inRow =
				fromBack === rows - 1 ? order.length - fromBack * across : across;
			const offset = row % 2 === 0 ? 0 : SPACING * 0.22;
			const x = (i - fromBack * across - (inRow - 1) / 2) * SPACING + offset;
			const placed = marks.get(guest.key);
			if (placed) {
				placed.x = x;
				placed.y = row * STEP;
				placed.z = (lines[row] ?? 0) + x * x * 0.03;
			}
		}
		frameBox = {
			back: lines.at(-1) ?? 0,
			half: ((across - 1) / 2) * SPACING + 0.9,
			top: (rows - 1) * STEP + 2.3,
		};
		set?.dispose();
		set = buildGroupSet(kit, stage.scene, {
			half: frameBox.half,
			rows: lines,
			step: STEP,
			top: frameBox.top,
		});
	}

	/** Backs the camera off until everyone fits the canvas, the front row's
	 * ends too: they stand nearest the camera, so they would leave it first. */
	function frameUp() {
		const vTan = Math.tan((FOV * Math.PI) / 360) * FILL;
		const hTan = vTan * (size.width / size.height);
		const target = new THREE.Vector3(0, frameBox.top * 0.5, frameBox.back / 2);
		const sin = Math.sin(pitch);
		const cos = Math.cos(pitch);
		let distance = 5;
		const see = (x: number, y: number, z: number) => {
			const up = (y - target.y) * cos - (z - target.z) * sin;
			const nearer = (y - target.y) * sin + (z - target.z) * cos;
			distance = Math.max(
				distance,
				nearer + Math.max(Math.abs(x) / hTan, Math.abs(up) / vTan)
			);
		};
		for (const { height, x, y, z } of marks.values()) {
			see(Math.abs(x) + 0.7, y, z);
			see(Math.abs(x) + 0.7, y + height + 0.3, z);
		}
		see(0, frameBox.top + 1.4, frameBox.back);
		fit = { distance, target };
		set?.haze(distance);
		for (const placed of marks.values()) {
			placeMerc(placed);
		}
	}

	function resize(width: number, height: number) {
		size = { height: Math.max(1, height), width: Math.max(1, width) };
		stage.resize(size.width, size.height);
		const count = perRow(order.length, size.width / size.height);
		if (count !== across) {
			arrange(count);
		}
		frameUp();
	}

	resize(canvas.clientWidth, canvas.clientHeight);

	async function add(guest: Guest) {
		const placed = marks.get(guest.key);
		if (!placed || placed.merc) {
			return;
		}
		const merc = await stage.merc({
			clip: standClip(guest.cls),
			cls: guest.cls,
			cosmetics: guest.cosmetics,
			team: guest.team,
		});
		if (gone) {
			merc.dispose();
			return;
		}
		const box = new THREE.Box3().setFromObject(merc.group);
		if (Number.isFinite(box.max.y) && box.max.y > 0.5) {
			placed.height = box.max.y;
		}
		merc.group.scale.setScalar(0.001);
		placed.merc = merc;
		placed.born = time;
		placeMerc(placed);
	}

	function cheer(key: string) {
		const placed = marks.get(key);
		if (!placed?.merc || placed.cheerUntil > time) {
			return;
		}
		placed.merc.play(cheerClip(placed.cls), { loop: false });
		placed.cheerUntil = time + CHEER_SECONDS;
	}

	/** Now and then a random guest cheers on their own. */
	function idleCheer() {
		if (time < nextCheer) {
			return;
		}
		nextCheer = time + IDLE_CHEER * (0.6 + Math.random() * 0.8);
		const ready = [...marks.values()].filter((placed) => placed.merc);
		const pick = ready[Math.floor(Math.random() * ready.length)];
		if (pick) {
			cheer(pick.key);
		}
	}

	/** Grows a merc in as he arrives and stands him back after a cheer. */
	function animate(placed: Placed, calm: boolean) {
		const { merc } = placed;
		if (!merc) {
			return;
		}
		const grown = Math.min(1, (time - placed.born) / POP);
		merc.group.scale.setScalar(calm ? 1 : Math.max(0.001, easeOutBack(grown)));
		if (placed.cheerUntil > 0 && time > placed.cheerUntil) {
			placed.cheerUntil = 0;
			merc.play(standClip(placed.cls));
		}
	}

	const point = new THREE.Vector3();
	const foot = new THREE.Vector3();

	function frame(dt: number, calm: boolean): Head[] {
		time += dt;
		const yaw = (calm ? 0 : Math.sin(time * 0.11) * SWAY) + dragYaw;
		const { distance, target } = fit;
		camera.position.set(
			target.x + Math.sin(yaw) * Math.cos(pitch) * distance,
			target.y + Math.sin(pitch) * distance,
			target.z + Math.cos(yaw) * Math.cos(pitch) * distance
		);
		camera.lookAt(target);
		set?.tick(dt, time, calm);
		if (!calm) {
			idleCheer();
		}
		const heads: Head[] = [];
		for (const placed of marks.values()) {
			animate(placed, calm);
			point.set(placed.x, placed.y + placed.height + 0.16, placed.z);
			point.project(camera);
			foot.set(placed.x, placed.y, placed.z).project(camera);
			heads.push({
				cheering: placed.cheerUntil > time,
				key: placed.key,
				shown: placed.merc !== null && point.z < 1,
				tall: ((point.y - foot.y) / 2) * size.height,
				x: ((point.x + 1) / 2) * size.width,
				y: ((1 - point.y) / 2) * size.height,
			});
		}
		stage.frame(dt);
		return heads;
	}

	return {
		add,
		cheer,
		dispose() {
			gone = true;
			set?.dispose();
			for (const placed of marks.values()) {
				placed.merc?.dispose();
			}
			marks.clear();
			stage.dispose();
		},
		drag(dx) {
			const turn = (dx / Math.max(320, size.width)) * 1.6;
			dragYaw = Math.max(-DRAG_LIMIT, Math.min(DRAG_LIMIT, dragYaw - turn));
		},
		frame,
		resize,
	};
}
