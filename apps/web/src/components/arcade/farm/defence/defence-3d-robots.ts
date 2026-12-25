/**
 * Farm defence in 3D: TF2's own Mann vs. Machine robots on the lanes. The next
 * wave waits at the gate; each robot walks in with its class's own run,
 * stops at the crop in its way, fires with its own weapon, and falls apart
 * into the pieces the game has for it. Field space, in metres.
 */
import {
	cropX,
	type FieldCrop,
	type FieldRobot,
	waveRobots,
} from "@hype/contracts/farm-defence-game";
import {
	DEFENCE,
	DEFENCE_ROBOT_IDS,
	DEFENCE_ROBOTS,
	type DefenceRobotId,
} from "@hype/contracts/farm-defence-rules";
import {
	createRobotKit,
	type RobotMould,
	type StageKit,
	type StageRobot,
} from "@hype/tf-stage";
import type * as Three from "three";

import type { FarmModels } from "../farm-3d-models";
import type { DefenceFx } from "./defence-3d-fx";
import type { DefenceMarks } from "./defence-3d-marks";
import { createRobotShots } from "./defence-3d-shots";
import { createSkins, type Skin } from "./defence-3d-skins";
import { DEFENCE_QUEUE, ROBOT_CLIPS, ROBOT_LOOKS } from "./defence-3d-spec";
import { xAt, zAt } from "./defence-3d-view";
import type { DefenceChanges } from "./defence-changes";
import type { DefenceView } from "./defence-loop";

/** Seconds a hit and an electric shock show. */
const HIT_S = 0.09;
const SAP_S = 0.45;
/** Seconds between walking and standing. */
const BLEND_S = 0.15;
/** The pace a robot of the queue moves up at, metres a second. */
const QUEUE_PACE = 1.1;
/** How closely the drawing follows the rules, a share of the gap a second. */
const FOLLOW = 11;

interface Walker {
	body: StageRobot | null;
	clock: number;
	/** Seconds since it fired, was hit and was sapped. */
	fired: number;
	goal: number;
	/** What is left of it, 0 to 1. */
	health: number;
	hit: number;
	kind: DefenceRobotId;
	lane: number;
	sapped: number;
	skin: Skin;
	soaked: boolean;
	/** Waits at the gate. */
	waits: boolean;
	/** The share of its walk that shows over standing. */
	walk: number;
	x: number;
	z: number;
}

export interface DefenceRobots {
	dispose: () => void;
	/** Where the robot nearest to `x` of a lane is drawn. */
	find: (lane: number, x: number) => { height: number; x: number } | null;
	/** Resolves once every robot of these kinds can be drawn. */
	load: (kinds: readonly DefenceRobotId[]) => Promise<void>;
	/** What the robots did since the last tick; before `set`. */
	play: (changes: DefenceChanges) => void;
	set: (view: DefenceView) => void;
	/** Where every robot stands, for its shadow. */
	shadows: (put: (x: number, z: number, size: number) => void) => void;
	step: (dt: number, marks: DefenceMarks) => void;
}

/** Robots of one lane do not walk in one line. */
const aside = (id: number, kind: DefenceRobotId) =>
	kind === "giant" ? 0 : (((id * 7) % 5) - 2) * 0.085;

export function createDefenceRobots(
	kit: StageKit,
	base: string,
	models: FarmModels,
	parent: Three.Object3D,
	fx: DefenceFx,
	{ phone, shadows }: { phone: boolean; shadows: boolean }
): DefenceRobots {
	const { THREE } = kit;
	const robots = createRobotKit(kit, base, (url) => models.load(url));
	const moulds = new Map<DefenceRobotId, RobotMould>();
	const spare = new Map<DefenceRobotId, StageRobot[]>();
	const skins = createSkins(THREE);
	const shots = createRobotShots(THREE, fx);
	const live = new Map<number, Walker>();
	const queue = new Map<number, Walker>();
	/** How many of the wave had come in when the queue was last drawn. */
	let came = 0;
	let wave = 0;
	let gone = false;
	let frame = 0;
	const spot = new THREE.Vector3();

	async function load(kinds: readonly DefenceRobotId[]) {
		await Promise.all(
			kinds.map(async (kind) => {
				const mould = await robots.mould(ROBOT_LOOKS[kind].spec);
				if (!gone) {
					moulds.set(kind, mould);
					standReady(kind);
				}
			})
		);
	}

	const heightOf = (kind: DefenceRobotId) =>
		(moulds.get(kind)?.height ?? 1.9) * ROBOT_LOOKS[kind].scale;

	/** A body for this kind, one that is free or a new one. */
	function bodyFor(kind: DefenceRobotId): StageRobot | null {
		const free = spare.get(kind)?.pop();
		if (free) {
			free.root.visible = true;
			return free;
		}
		const mould = moulds.get(kind);
		if (!mould) {
			return null;
		}
		const body = mould.make();
		body.root.scale.setScalar(ROBOT_LOOKS[kind].scale);
		body.root.rotation.y = -Math.PI / 2;
		for (const mesh of body.meshes) {
			mesh.castShadow = shadows;
			mesh.receiveShadow = shadows;
			mesh.userData.plain = mesh.material;
		}
		parent.add(body.root);
		return body;
	}

	/** One waits out of sight, so the graphics card has its kind in time. */
	function standReady(kind: DefenceRobotId) {
		const body = spare.has(kind) ? null : bodyFor(kind);
		if (body) {
			body.root.visible = false;
			spare.set(kind, [body]);
		}
	}

	function wear(walker: Walker, skin: Skin) {
		if (walker.skin === skin || !walker.body) {
			return;
		}
		walker.skin = skin;
		for (const mesh of walker.body.meshes) {
			skins.wear(mesh, skin);
		}
	}

	function release(walker: Walker) {
		const { body, kind } = walker;
		if (!body) {
			return;
		}
		wear(walker, "plain");
		body.root.visible = false;
		const free = spare.get(kind) ?? [];
		free.push(body);
		spare.set(kind, free);
		walker.body = null;
	}

	const newWalker = (
		kind: DefenceRobotId,
		lane: number,
		x: number,
		id: number
	): Walker => ({
		body: null,
		clock: (id * 0.37) % 1.3,
		fired: 9,
		goal: x,
		health: 1,
		hit: 9,
		kind,
		lane,
		sapped: 9,
		skin: "plain",
		soaked: false,
		waits: false,
		walk: 0,
		x,
		z: zAt(lane) + aside(id, kind),
	});

	/** Sends the robot at `index` of the wave to its place at the gate. */
	function waitAt(
		index: number,
		{ kind, lane }: { kind: DefenceRobotId; lane: number },
		before: number
	) {
		const goal = xAt(DEFENCE_QUEUE.first + before * DEFENCE_QUEUE.apart);
		let walker = queue.get(index);
		if (!walker) {
			// It walks up from behind the gate.
			walker = newWalker(kind, lane, goal + 1.6, index);
			walker.waits = true;
			queue.set(index, walker);
		}
		walker.goal = goal;
	}

	function clearQueue() {
		for (const walker of queue.values()) {
			release(walker);
		}
		queue.clear();
	}

	/** The next robots stand at the gate, the first of each lane in front. */
	function setQueue(view: DefenceView) {
		if (view.wave !== wave) {
			clearQueue();
			({ wave } = view);
		}
		const list = waveRobots(view.seed, view.wave);
		const first = view.phase === "break" ? 0 : list.length - view.coming;
		came = first;
		const most = phone ? DEFENCE_QUEUE.total.phone : DEFENCE_QUEUE.total.desk;
		const lanes = new Map<number, number>();
		let shown = 0;
		for (let index = first; index < list.length; index += 1) {
			const next = list[index];
			const before = next ? (lanes.get(next.lane) ?? 0) : 0;
			if (!next || shown >= most || before >= DEFENCE_QUEUE.perLane) {
				continue;
			}
			lanes.set(next.lane, before + 1);
			shown += 1;
			waitAt(index, next, before);
		}
	}

	/** The robot that comes in is the one that waited for it. */
	function comeIn(robot: FieldRobot, index: number): Walker {
		const waiting = queue.get(index);
		queue.delete(index);
		if (waiting && waiting.kind === robot.kind && waiting.lane === robot.lane) {
			waiting.waits = false;
			return waiting;
		}
		if (waiting) {
			release(waiting);
		}
		return newWalker(robot.kind, robot.lane, xAt(robot.x), robot.id);
	}

	function dropBody(body: StageRobot) {
		body.root.removeFromParent();
		body.root.traverse((node) => {
			// Every copy has bones of its own on the graphics card.
			(node as Partial<Three.SkinnedMesh>).skeleton?.dispose();
		});
	}

	/** Moves it to where the rules have it; answers its pace, metres a second. */
	function moveOn(walker: Walker, dt: number): number {
		const gap = walker.goal - walker.x;
		const by = walker.waits
			? Math.sign(gap) * Math.min(Math.abs(gap), QUEUE_PACE * dt)
			: gap * (1 - Math.exp(-dt * FOLLOW));
		walker.x += by;
		return dt > 0 ? Math.abs(by) / dt : 0;
	}

	function skinOf({ hit, sapped, soaked }: Walker): Skin {
		if (hit < HIT_S) {
			return "hit";
		}
		if (sapped < SAP_S) {
			return "sapped";
		}
		return soaked ? "soaked" : "plain";
	}

	/** Its legs: its class's run over its class's stand. */
	function turnLegs({ clock, kind, walk }: Walker, body: StageRobot) {
		const mould = moulds.get(kind);
		const run = mould?.clips.get(ROBOT_CLIPS.run);
		const stand = mould?.clips.get(ROBOT_CLIPS.stand);
		if (run && stand) {
			body.pose([
				{ clip: run, time: clock % run.duration, weight: walk },
				{ clip: stand, time: clock % stand.duration, weight: 1 - walk },
			]);
		}
	}

	/** Walks, turns its legs over and shows how it is doing. */
	function stepWalker(walker: Walker, dt: number, poses: boolean) {
		const { kind } = walker;
		walker.body ??= bodyFor(kind);
		walker.fired += dt;
		walker.hit += dt;
		walker.sapped += dt;
		const speed = moveOn(walker, dt);
		const { body } = walker;
		if (!body) {
			return;
		}
		const look = ROBOT_LOOKS[kind];
		const usual = xAt(DEFENCE_ROBOTS[kind].speed * DEFENCE.ticksPerSecond);
		const walks = speed > usual * 0.08 && walker.fired > 0.25;
		walker.walk = Math.min(
			1,
			Math.max(0, walker.walk + ((walks ? 1 : -1) * dt) / BLEND_S)
		);
		const rate = walks ? Math.min(1.5, Math.max(0.3, speed / usual)) : 1;
		walker.clock += dt * (walks ? look.pace * rate : 1);

		const kick = Math.max(0, 1 - walker.fired / 0.16);
		const pain = Math.max(0, 1 - walker.hit / 0.18);
		body.root.position.set(walker.x + kick * 0.07 + pain * 0.03, 0, walker.z);
		body.root.rotation.z = -kick * 0.05;
		wear(walker, skinOf(walker));
		if (poses) {
			turnLegs(walker, body);
		}
	}

	/** A robot fires at the crop in its way. */
	function fire(walker: Walker, crop: FieldCrop) {
		walker.fired = 0;
		const height = heightOf(walker.kind);
		shots[ROBOT_LOOKS[walker.kind].shot](
			new THREE.Vector3(
				walker.x - height * 0.42,
				height * 0.62,
				walker.z + height * 0.1
			),
			new THREE.Vector3(xAt(cropX(crop.tile)) + 0.2, 0.42, zAt(crop.lane))
		);
	}

	/** It falls apart into the pieces the game has for its class. */
	function fallApart({ kind, x, z }: Walker) {
		const { gibs, scale } = ROBOT_LOOKS[kind];
		fx.breakRobot(gibs, spot.set(x, 0, z), scale, heightOf(kind));
	}

	/** A vine sparks: everything next to it shows the shock. */
	function shock(lane: number, x: number) {
		for (const walker of live.values()) {
			if (walker.lane === lane && Math.abs(walker.goal - xAt(x)) < 0.75) {
				walker.sapped = 0;
			}
		}
	}

	return {
		dispose() {
			gone = true;
			for (const walker of [...live.values(), ...queue.values()]) {
				release(walker);
			}
			for (const bodies of spare.values()) {
				for (const body of bodies) {
					dropBody(body);
				}
			}
			skins.dispose();
			robots.dispose();
		},
		find(lane, x) {
			let near: Walker | null = null;
			for (const walker of live.values()) {
				if (
					walker.lane === lane &&
					(!near ||
						Math.abs(walker.goal - xAt(x)) < Math.abs(near.goal - xAt(x)))
				) {
					near = walker;
				}
			}
			return near ? { height: heightOf(near.kind), x: near.x } : null;
		},
		load,
		play(changes) {
			for (const { crop, robot } of changes.attacks) {
				const walker = live.get(robot.id);
				if (walker) {
					fire(walker, crop);
				}
			}
			for (const { id } of changes.brokenRobots) {
				const walker = live.get(id);
				if (walker) {
					fallApart(walker);
				}
			}
			for (const [id, walker] of live) {
				if (changes.hurt.has(id)) {
					walker.hit = 0;
				}
			}
			for (const { kind, lane, x } of changes.effects) {
				if (kind === "sap") {
					shock(lane, x);
				}
			}
		},
		set(view) {
			const seen = new Set<number>();
			let index = view.wave === wave ? came : 0;
			for (const robot of view.robots) {
				seen.add(robot.id);
				let walker = live.get(robot.id);
				if (!walker) {
					walker = comeIn(robot, index);
					index += 1;
					live.set(robot.id, walker);
				}
				walker.goal = xAt(robot.x);
				walker.health = robot.hp / robot.maxHp;
				walker.soaked = robot.soaked > 0;
			}
			for (const [id, walker] of live) {
				if (!seen.has(id)) {
					release(walker);
					live.delete(id);
				}
			}
			setQueue(view);
		},
		shadows(put) {
			for (const walker of [...live.values(), ...queue.values()]) {
				if (walker.body) {
					put(walker.x, walker.z, heightOf(walker.kind) * 0.75);
				}
			}
		},
		step(dt, marks) {
			frame += 1;
			let place = 0;
			// A big wave turns its legs over every second frame, by halves.
			const halves = live.size + queue.size > (phone ? 8 : 18);
			for (const walker of [...live.values(), ...queue.values()]) {
				place += 1;
				stepWalker(walker, dt, !halves || (place + frame) % 2 === 0);
				if (walker.health < 1) {
					const height = heightOf(walker.kind);
					spot.set(walker.x, height + 0.16, walker.z);
					marks.bar(spot, walker.health, height * 0.5, true);
				}
			}
		},
	};
}

/** Every kind, the ones of the first waves first. */
export const ROBOTS_BY_WAVE: readonly DefenceRobotId[] = [
	...DEFENCE_ROBOT_IDS,
].sort((a, b) => DEFENCE_ROBOTS[a].fromWave - DEFENCE_ROBOTS[b].fromWave);
