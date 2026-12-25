/**
 * Smissmas Sleigh Run in 3D: what the player flies for and flies round: the
 * light over a chimney, sacks and bubbles, rockets, robots that steal, and
 * what is thrown. The roofs under them are sleigh-3d-town.ts.
 */
import type { SleighItem } from "@hype/contracts/sleigh-course";
import { aimAt, landingZ, TREE_Z } from "@hype/contracts/sleigh-engine";
import { HAZARDS, SLEIGH } from "@hype/contracts/sleigh-rules";
import type { SleighDrop, SleighGame } from "@hype/contracts/sleigh-state";
import type { RobotKit, StageKit, StageRobot } from "@hype/tf-stage";
import type * as Three from "three";

import type { DefenceFx } from "../farm/defence/defence-3d-fx";
import {
	type Crowd,
	createCrowd,
	type ShapeStock,
} from "../farm/defence/defence-3d-shapes";
import { softGlow } from "../farm/defence/defence-3d-sprites";
import {
	beamPicture,
	bubblePicture,
	hash,
	ringPicture,
	type SignKind,
	signPicture,
	warningPicture,
} from "./sleigh-3d-art";
import { type Cards, createCards } from "./sleigh-3d-cards";
import { PRESENT_TINTS } from "./sleigh-3d-sleigh";
import {
	CLIPS,
	GROUND,
	JETPACK,
	PRESENT,
	ROCKET,
	SACK,
	THIEF,
	TREE,
} from "./sleigh-3d-spec";
import { createTree } from "./sleigh-3d-tree";
import { GIFT_EVERY, giftsFlown, type SleighShot } from "./sleigh-painter";

const WARM = 0xff_b6_4a;
const RED = 0xff_2a_1e;
const BUBBLE = {
	boost: 0xff_8c_2e,
	shield: 0x4a_b4_ff,
	star: 0xff_d8_3a,
} as const;
type BubbleKind = keyof typeof BUBBLE;
const isBubble = (kind: string): kind is BubbleKind => kind in BUBBLE;
/** What stands in the way until it is behind the sleigh. */
const DANGERS: readonly string[] = ["stack", "tower", "turret"];
const isDanger = (kind: string) => DANGERS.includes(kind);

/** How far ahead things show, metres. */
const SEES = 190;
const THIEVES = 4;

export interface Things {
	dispose: () => void;
	step: (shot: SleighShot, at: Three.Vector3, elapsed: number) => void;
}

/** Where a thrown present is, `ticks` after it left the hand. */
export function dropSpot({ from, item, x, z }: SleighDrop, ticks: number) {
	const k = Math.min(1, Math.max(0, ticks / SLEIGH.fallTicks));
	const end = item < 0 ? -2.4 : -0.6;
	return {
		x: from.x + (x - from.x) * k,
		y:
			from.y + 0.6 + (end - from.y - 0.6) * k * k + Math.sin(k * Math.PI) * 0.9,
		z: from.z + (z - from.z) * k,
	};
}

export async function createThings(
	kit: StageKit,
	parent: Three.Object3D,
	stock: ShapeStock,
	robots: RobotKit,
	fx: DefenceFx,
	{ calm, lifted }: { calm: boolean; lifted: Three.Vector3 }
): Promise<Things> {
	const { THREE } = kit;
	const [present, sack, rocket, mould, pack] = await Promise.all([
		stock.pieces([{ at: [0, -0.45, 0], height: 0.9, model: PRESENT }]),
		stock.pieces([{ at: [0, -0.95, 0], height: 1.9, model: SACK }]),
		stock.loose(ROCKET, 2.4),
		robots.mould(THIEF),
		stock.loose(JETPACK, 1),
	]);
	const crowds: Crowd[] = [];
	const gather = (shape: { parts: typeof present.parts }, most: number) => {
		const crowd = createCrowd(THREE, parent, shape.parts, most, false);
		crowds.push(crowd);
		return crowd;
	};
	const presents = gather(present, 40);
	const sacks = gather(sack, 6);
	const flying = gather(rocket, 6);
	const packs = gather(pack, THIEVES);
	const lump = {
		geometry: new THREE.IcosahedronGeometry(0.42, 0),
		material: new THREE.MeshLambertMaterial({
			color: 0x5c_56_66,
			emissive: 0x24_08_04,
			flatShading: true,
		}),
	};
	const coals = gather({ parts: [lump] }, 12);

	const beams = createCards(THREE, parent, beamPicture(THREE), { most: 40 });
	const glow = createCards(THREE, parent, softGlow(THREE), {
		most: 200,
		order: 5,
	});
	const bubbles = createCards(THREE, parent, bubblePicture(THREE), {
		most: 12,
		order: 6,
	});
	const rings = createCards(THREE, parent, ringPicture(THREE), {
		flat: true,
		glows: false,
		most: 2,
		order: 9,
		top: true,
	});
	const warnings = createCards(THREE, parent, warningPicture(THREE), {
		glows: false,
		most: 6,
		order: 9,
		top: true,
	});
	const signs = Object.fromEntries(
		(["boost", "coal", "present", "shield", "star"] as const).map((kind) => [
			kind,
			createCards(THREE, parent, signPicture(THREE, kind), {
				glows: false,
				most: 20,
				order: 7,
			}),
		])
	) as Record<SignKind, Cards>;
	const cards = [
		beams,
		glow,
		bubbles,
		rings,
		warnings,
		...Object.values(signs),
	];
	const all = [...crowds, ...cards];
	const tree = await createTree(THREE, parent, stock, glow);

	const gang: StageRobot[] = Array.from({ length: THIEVES }, () => {
		const robot = mould.make();
		robot.root.visible = false;
		parent.add(robot.root);
		return robot;
	});
	const stand = mould.clips.get(CLIPS.stand);
	const tints = PRESENT_TINTS.map((tint) => new THREE.Color(tint));

	const spot = new THREE.Vector3();
	const turn = new THREE.Quaternion();
	const size = new THREE.Vector3();
	const matrix = new THREE.Matrix4();
	const spin = new THREE.Euler();
	const put = (x: number, y: number, z: number, big: number) =>
		matrix.compose(
			spot.set(x, y, -z),
			turn.setFromEuler(spin),
			size.setScalar(big)
		);
	const lift = (x: number, y: number, z: number) =>
		new THREE.Vector3(x, y, -z).add(lifted);

	function chimney({ kind, x, z }: SleighItem, near: number, elapsed: number) {
		const bad = kind === "naughty";
		const pulse = 0.72 + Math.sin(elapsed * 4 + z) * 0.14;
		beams.add(x, 6.2, z, 2.9, 12.4, bad ? RED : WARM, pulse * near);
		glow.add(x, 0.3, z - 0.2, 4.6, 3.4, bad ? RED : WARM, 0.85 * near);
		const high = 2.5 + Math.sin(elapsed * 2.6 + z) * 0.18;
		signs[bad ? "coal" : "present"].add(x, high, z, 1.75, 1.75, 0xff_ff_ff);
	}

	function pickup(
		{ kind, x, y, z }: SleighItem,
		near: number,
		elapsed: number
	) {
		const bob = Math.sin(elapsed * 2.8 + z) * 0.16;
		spin.set(0, elapsed * 1.6 + z, 0);
		if (kind === "gift") {
			presents.add(put(x, y + bob, z, 1), tints[Math.round(z) % tints.length]);
			glow.add(x, y + bob, z + 0.4, 2.6, 2.6, 0xff_d0_70, 0.4 * near);
		} else if (kind === "sack") {
			sacks.add(put(x, y + bob, z, 1));
			glow.add(x, y + bob, z + 0.5, 6, 6, 0xff_c8_50, 0.75 * near);
		} else if (isBubble(kind)) {
			glow.add(x, y + bob, z + 0.3, 5.4, 5.4, BUBBLE[kind], 0.55 * near);
			bubbles.add(x, y + bob, z, 3.1, 3.1, BUBBLE[kind]);
			signs[kind].add(x, y + bob, z - 0.1, 1.7, 1.7, 0xff_ff_ff);
		}
	}

	function hazard({ kind, x, z }: SleighItem, elapsed: number) {
		// A red lamp says "not here" from far away.
		const on = Math.sin(elapsed * 7 + z) > -0.2 ? 1 : 0.25;
		if (kind === "stack") {
			glow.add(x, HAZARDS.stack.top + 0.25, z - 1, 2.6, 2.6, RED, on);
		} else if (kind === "tower") {
			glow.add(x, 9.1, z - 1, 3.4, 3.4, RED, on);
		} else if (kind === "turret") {
			glow.add(x, 0.4, z - 1.2, 2.2, 2.2, RED, on * 0.8);
		}
	}

	/** Shows one item of the route that is not a thief. */
	function show(game: SleighGame, index: number, elapsed: number) {
		const item = game.items[index] as SleighItem;
		if (isDanger(item.kind)) {
			hazard(item, elapsed);
			return;
		}
		if (game.spent[index]) {
			return;
		}
		// Far lights are weak, or they would all run together into one.
		const near = Math.min(1, ((game.z + SEES - item.z) / 120) ** 1.5);
		if (item.kind !== "chimney" && item.kind !== "naughty") {
			pickup(item, near, elapsed);
		} else if (item.z > game.z) {
			chimney(item, near, elapsed);
		}
	}

	/** Shows what is ahead, and answers which thieves have not set off yet. */
	function ahead(game: SleighGame, elapsed: number) {
		const waiting: { x: number; y: number; z: number }[] = [];
		for (
			let index = Math.max(0, game.next - 4);
			index < game.items.length;
			index += 1
		) {
			const item = game.items[index] as SleighItem;
			if (item.z > game.z + SEES) {
				break;
			}
			if (item.kind === "thief") {
				if (!game.spent[index]) {
					waiting.push(item);
				}
			} else {
				show(game, index, elapsed);
			}
		}
		return waiting;
	}

	function thieves(
		list: readonly { x: number; y: number; z: number }[],
		elapsed: number
	) {
		for (const [index, robot] of gang.entries()) {
			const thief = list[index];
			robot.root.visible = thief !== undefined;
			if (!thief) {
				continue;
			}
			const { x, y, z } = thief;
			const bob = Math.sin(elapsed * 3.4 + z) * 0.2;
			robot.root.position.set(x, y - 1.1 + bob, -z);
			robot.root.rotation.set(0.22, Math.sin(elapsed * 2 + z) * 0.2, 0);
			robot.root.scale.setScalar(1.25);
			if (stand) {
				robot.pose([{ clip: stand, time: elapsed + z, weight: 1 }]);
			}
			spin.set(0, 0, 0);
			packs.add(put(x, y + 0.45 + bob, z + 0.55, 1.5));
			const flame = 0.8 + hash(Math.floor(elapsed * 30), index) * 0.5;
			for (const side of [-0.42, 0.42]) {
				glow.add(x + side, y - 0.7 + bob, z + 0.6, 0.9, 2 * flame, 0xff_9a_30);
			}
			glow.add(x, y + 0.3, z + 0.9, 4.4, 4.4, 0x4a_8c_ff, 0.55);
		}
	}

	function rockets(game: SleighGame, now: number, elapsed: number) {
		for (const { fired, from, lands, x, y } of game.rockets) {
			const k = Math.min(1, (now - fired) / (lands - fired));
			const there = game.z + ((lands - now) / SLEIGH.rate) * game.speed;
			const at = {
				x: from.x + (x - from.x) * k,
				y: 0.6 + (y - 0.6) * k,
				z: from.z + (there - from.z) * k,
			};
			spin.set(0, 0, 0);
			spot.set(x - from.x, y - 0.6, from.z - there).normalize();
			turn.setFromUnitVectors(size.set(0, 1, 0), spot);
			matrix.compose(spot.set(at.x, at.y, -at.z), turn, size.setScalar(1));
			flying.add(matrix);
			glow.add(at.x, at.y, at.z + 0.4, 2.8, 2.8, 0xff_8a_2a);
			fx.smoke(lift(at.x, at.y, at.z + 0.8), 0.5, 1.6, 0.5);
			const close = 5.6 - k * 2.2;
			const blink = Math.sin(elapsed * 22) > -0.3 ? 1 : 0.55;
			warnings.add(
				x,
				y,
				Math.max(game.z + 1, there),
				close,
				close,
				0xff_4a_38,
				blink
			);
		}
	}

	function drops(game: SleighGame, now: number, elapsed: number) {
		for (const drop of game.drops) {
			const at = dropSpot(drop, now - drop.thrown);
			spin.set(elapsed * 7, elapsed * 5, 0);
			if (drop.load === "coal") {
				coals.add(put(at.x, at.y, at.z, 1));
			} else {
				presents.add(
					put(at.x, at.y, at.z, 0.85),
					tints[drop.id % tints.length]
				);
				glow.add(at.x, at.y, at.z + 0.3, 1.8, 1.8, 0xff_d0_70, 0.5);
			}
		}
	}

	/** The presents that are left, on their way to the tree. */
	function gifts(shot: SleighShot, at: Three.Vector3) {
		const flown = giftsFlown(shot);
		for (let i = 0; i < flown; i += 1) {
			const k = Math.min(1, (shot.ended - i * GIFT_EVERY) / 1.1);
			const round = i * 2.4;
			const high = GROUND + TREE.height * (0.3 + hash(i, 41) * 0.45);
			const x = at.x + (Math.cos(round) * 4 - at.x) * k;
			const y = at.y + (high - at.y) * k + Math.sin(k * Math.PI) * 5;
			const z = -at.z + (TREE_Z + TREE.ahead - 6 + at.z) * k;
			if (k < 1) {
				spin.set(k * 9 + i, k * 7, 0);
				presents.add(put(x, y, z, 1.1), tints[i % tints.length]);
			}
			const light =
				k < 1
					? 0.7
					: Math.max(0, 1 - (shot.ended - i * GIFT_EVERY - 1.1) * 2.2);
			glow.add(x, y, z, k < 1 ? 2.6 : 8, k < 1 ? 2.6 : 8, 0xff_d8_70, light);
		}
	}

	/** Where a present thrown now comes down. It turns gold over a chimney that
	 * wants one and red over one that wants coal. */
	function ring(shot: SleighShot, at: Three.Vector3, elapsed: number) {
		const { ended, game } = shot;
		if (ended > 0 || game.phase !== "route") {
			return;
		}
		const z = landingZ(game) + game.speed * shot.since;
		const aim = aimAt(game, game.x, landingZ(game));
		const bad = aim ? game.items[aim.item]?.kind === "naughty" : false;
		const big = aim ? 3.5 + Math.sin(elapsed * 18) * 0.25 : 2.5;
		let tint = 0xe8_f2_ff;
		if (aim) {
			tint = bad ? 0xff_3a_2a : 0x5a_f0_6a;
		}
		if (aim?.grade === "perfect" && !bad) {
			tint = 0xff_dc_3a;
		}
		rings.add(at.x, 0.25, z, big, big, tint);
	}

	/** Smoke from the chimneys close by. */
	function smoke(game: SleighGame, dt: number) {
		if (calm || Math.random() > dt * 9) {
			return;
		}
		const index = game.next + Math.floor(Math.random() * 7);
		const item = game.items[index];
		if (item && (item.kind === "chimney" || item.kind === "stack")) {
			const high = item.kind === "stack" ? HAZARDS.stack.top : 0.1;
			fx.smoke(lift(item.x, high, item.z), 0.6, 2.2, 0.32);
		}
	}

	return {
		dispose() {
			for (const one of all) {
				one.dispose();
			}
			tree.dispose();
			lump.geometry.dispose();
			lump.material.dispose();
			for (const robot of gang) {
				robot.root.removeFromParent();
			}
		},
		step(shot, at, elapsed) {
			const { ended, game } = shot;
			const now = game.tick + (ended > 0 ? 0 : shot.since * SLEIGH.rate);
			for (const one of all) {
				one.start();
			}
			const waiting = ahead(game, elapsed);
			const awake = game.thieves.map(({ item, x, y }) => ({
				x,
				y,
				z: (game.items[item] as SleighItem).z,
			}));
			thieves([...awake, ...waiting], elapsed);
			if (ended === 0) {
				rockets(game, now, elapsed);
				drops(game, now, elapsed);
			}
			gifts(shot, at);
			ring(shot, at, elapsed);
			smoke(game, shot.dt);
			tree.step(
				-at.z,
				elapsed,
				game.finished ? 1 + Math.min(1, ended) * 0.7 : 1
			);
			for (const one of all) {
				one.end();
			}
		},
	};
}
