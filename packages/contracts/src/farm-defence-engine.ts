/**
 * Farm defence: the fight itself, one tick at a time. The browser runs it to
 * show the game and records the orders it gave; the server runs the same code
 * on the same orders (`replayDefence`) and keeps only what that replay says.
 * The state and the moves are in ./farm-defence-game. Zod free.
 */
import {
	type ComingRobot,
	cropX,
	type DefenceGame,
	type DefenceOrder,
	doMove,
	type FieldCrop,
	type FieldEffect,
	type FieldRobot,
	newDefence,
	waveRobots,
} from "./farm-defence-game";
import {
	cropDamage,
	DEFENCE,
	DEFENCE_CROPS,
	DEFENCE_LIMITS,
	DEFENCE_ROBOTS,
	type DefenceTwist,
	waveHealth,
	waveScrap,
} from "./farm-defence-rules";

/** The right edge of the field: nothing is shot, and nobody shoots, past it. */
const EDGE = DEFENCE.tiles * DEFENCE.tile;

const percent = (value: number, by: number): number =>
	Math.floor((value * by) / 100);

function show(
	game: DefenceGame,
	kind: FieldEffect["kind"],
	lane: number,
	x: number,
	from: number | null = null
) {
	game.effects.push({ from, id: game.nextId, kind, lane, x });
	game.nextId += 1;
}

const hurt = (robot: FieldRobot, damage: number) => {
	robot.hp -= robot.soaked > 0 ? percent(damage, DEFENCE.soakDamage) : damage;
};

/** The robots of a lane within `blast` units of `x`. */
const around = (game: DefenceGame, lane: number, x: number, blast: number) =>
	game.robots.filter(
		(robot) =>
			robot.lane === lane && robot.hp > 0 && Math.abs(robot.x - x) <= blast
	);

/** The robot nearest the barn that a crop can shoot. */
function targetOf(game: DefenceGame, crop: FieldCrop): FieldRobot | null {
	const from = crop.tile * DEFENCE.tile;
	const to = Math.min(
		EDGE,
		cropX(crop.tile) + DEFENCE_CROPS[crop.kind].range * DEFENCE.tile
	);
	let first: FieldRobot | null = null;
	for (const robot of game.robots) {
		if (
			robot.lane === crop.lane &&
			robot.hp > 0 &&
			robot.x >= from &&
			robot.x <= to &&
			(!first || robot.x < first.x)
		) {
			first = robot;
		}
	}
	return first;
}

/** A Sapper Vine drains the robots on it, and itself by as much. */
function sap(game: DefenceGame, vine: FieldCrop): boolean {
	const x = cropX(vine.tile);
	const damage = cropDamage(vine.kind, vine.level);
	let held = false;
	for (const robot of around(game, vine.lane, x, DEFENCE_CROPS.vine.blast)) {
		if (vine.hp <= 0) {
			break;
		}
		hurt(robot, damage);
		vine.hp -= damage;
		held = true;
	}
	if (held) {
		show(game, "sap", vine.lane, x);
	}
	return held;
}

function shoot(game: DefenceGame, crop: FieldCrop): boolean {
	const target = targetOf(game, crop);
	if (!target) {
		return false;
	}
	const { blast, soak } = DEFENCE_CROPS[crop.kind];
	const damage = cropDamage(crop.kind, crop.level);
	const { x } = target;
	const hit = blast > 0 ? around(game, crop.lane, x, blast) : [target];
	for (const robot of hit) {
		hurt(robot, damage);
		if (soak > 0) {
			robot.soaked = Math.max(robot.soaked, soak + 20 * (crop.level - 1));
		}
	}
	let kind: FieldEffect["kind"] = "shot";
	if (soak > 0) {
		kind = "soak";
	} else if (blast > 0) {
		kind = "rocket";
	}
	show(game, kind, crop.lane, x, cropX(crop.tile));
	return true;
}

function cropsAct(game: DefenceGame) {
	for (const crop of game.crops) {
		const { every } = DEFENCE_CROPS[crop.kind];
		if (crop.wait > 0) {
			crop.wait -= 1;
		} else if (every > 0) {
			const acted = crop.kind === "vine" ? sap(game, crop) : shoot(game, crop);
			if (acted) {
				crop.wait = every - 1;
			}
		}
	}
}

/** The crop in a robot's way: the nearest one ahead that can be hit. */
function inTheWay(game: DefenceGame, robot: FieldRobot): FieldCrop | null {
	let near: FieldCrop | null = null;
	for (const crop of game.crops) {
		if (
			crop.lane === robot.lane &&
			crop.kind !== "vine" &&
			crop.hp > 0 &&
			cropX(crop.tile) <= robot.x &&
			(!near || crop.tile > near.tile)
		) {
			near = crop;
		}
	}
	return near;
}

function stride(game: DefenceGame, robot: FieldRobot): number {
	let speed = percent(DEFENCE_ROBOTS[robot.kind].speed, game.twist.speed);
	if (robot.soaked > 0) {
		speed = percent(speed, DEFENCE.soakSpeed);
	}
	const sapped = game.crops.some(
		(crop) =>
			crop.kind === "vine" &&
			crop.hp > 0 &&
			crop.lane === robot.lane &&
			Math.abs(cropX(crop.tile) - robot.x) <= DEFENCE_CROPS.vine.blast
	);
	return Math.max(1, sapped ? percent(speed, DEFENCE.vineSpeed) : speed);
}

/** A Medic robot heals the robots of its lane close to it, never itself. */
function heal(game: DefenceGame, medic: FieldRobot) {
	const { heal: amount } = DEFENCE_ROBOTS[medic.kind];
	for (const robot of around(game, medic.lane, medic.x, 2 * DEFENCE.tile)) {
		if (robot !== medic) {
			robot.hp = Math.min(robot.maxHp, robot.hp + amount);
		}
	}
}

function robotActs(game: DefenceGame, robot: FieldRobot) {
	const rule = DEFENCE_ROBOTS[robot.kind];
	const act = robot.wait === 0;
	robot.wait = act ? rule.every - 1 : robot.wait - 1;
	if (act && rule.heal > 0) {
		heal(game, robot);
	}
	const crop = inTheWay(game, robot);
	if (crop && robot.x <= EDGE && robot.x - cropX(crop.tile) <= rule.reach) {
		if (act) {
			crop.hp -= rule.damage;
		}
	} else {
		robot.x -= stride(game, robot);
	}
	if (robot.soaked > 0) {
		robot.soaked -= 1;
	}
	if (robot.x <= 0) {
		game.barn = Math.max(0, game.barn - rule.barn);
		show(game, "barn", robot.lane, 0);
	}
}

/** A broken pumpkin blows up on the robots around it. */
function breakCrops(game: DefenceGame) {
	for (const crop of game.crops) {
		if (crop.hp <= 0) {
			const x = cropX(crop.tile);
			if (crop.kind === "pumpkin") {
				const damage = cropDamage(crop.kind, crop.level);
				const { blast } = DEFENCE_CROPS.pumpkin;
				for (const robot of around(game, crop.lane, x, blast)) {
					hurt(robot, damage);
				}
				show(game, "blast", crop.lane, x);
			} else {
				show(game, "break", crop.lane, x);
			}
		}
	}
	game.crops = game.crops.filter((crop) => crop.hp > 0);
}

function clearRobots(game: DefenceGame) {
	for (const robot of game.robots) {
		if (robot.hp <= 0) {
			const { scrap } = DEFENCE_ROBOTS[robot.kind];
			game.scrap += percent(scrap, game.twist.scrap);
			game.destroyed += 1;
			show(game, "break", robot.lane, Math.max(0, robot.x));
		}
	}
	game.robots = game.robots.filter((robot) => robot.hp > 0 && robot.x > 0);
}

function walkIn(game: DefenceGame) {
	const health = percent(waveHealth(game.wave), game.twist.health);
	while (game.coming[0] && game.coming[0].at <= game.waveTick) {
		const { kind, lane } = game.coming.shift() as ComingRobot;
		const hp = percent(DEFENCE_ROBOTS[kind].health, health);
		game.robots.push({
			hp,
			id: game.nextId,
			kind,
			lane,
			maxHp: hp,
			soaked: 0,
			wait: 0,
			x: DEFENCE.spawnX,
		});
		game.nextId += 1;
	}
	game.waveTick += 1;
}

function endOfTick(game: DefenceGame) {
	game.tick += 1;
	if (game.barn <= 0 || game.tick >= DEFENCE_LIMITS.maxTicks) {
		game.phase = "over";
		return;
	}
	if (
		game.phase !== "wave" ||
		game.coming.length > 0 ||
		game.robots.length > 0
	) {
		return;
	}
	game.held = game.wave;
	game.scrap += waveScrap(game.wave);
	if (game.wave >= DEFENCE.maxWaves) {
		game.phase = "over";
		return;
	}
	game.wave += 1;
	game.phase = "break";
	game.breakLeft = DEFENCE.breakTicks;
}

/** Plays one tick. Nothing happens once the run is over. */
export function stepDefence(game: DefenceGame): void {
	if (game.phase === "over") {
		return;
	}
	game.effects = [];
	if (game.phase === "break") {
		if (game.breakLeft > 0) {
			game.breakLeft -= 1;
		} else {
			game.phase = "wave";
			game.waveTick = 0;
			game.coming = waveRobots(game.seed, game.wave);
		}
	}
	if (game.phase === "wave") {
		walkIn(game);
	}
	cropsAct(game);
	for (const robot of game.robots) {
		if (robot.hp > 0) {
			robotActs(game, robot);
		}
	}
	breakCrops(game);
	clearRobots(game);
	endOfTick(game);
}

/* --------------------------------- replay --------------------------------- */

export type DefenceReplay =
	| {
			barn: number;
			destroyed: number;
			/** Waves held. */
			held: number;
			ok: true;
	  }
	| { ok: false; reason: "bad-order" | "bad-ticks" | "out-of-order" };

/**
 * Plays a run again from its orders, for `ticks` ticks. An order the game
 * would not have allowed means the list is not from a real run.
 */
export function replayDefence(
	seed: number,
	twist: DefenceTwist,
	orders: readonly DefenceOrder[],
	ticks: number
): DefenceReplay {
	if (
		!Number.isInteger(ticks) ||
		ticks < 0 ||
		ticks > DEFENCE_LIMITS.maxTicks
	) {
		return { ok: false, reason: "bad-ticks" };
	}
	const game = newDefence(seed, twist);
	for (const order of orders) {
		if (order.tick < game.tick || order.tick > ticks) {
			return { ok: false, reason: "out-of-order" };
		}
		while (game.tick < order.tick && game.phase !== "over") {
			stepDefence(game);
		}
		if (!doMove(game, order)) {
			return { ok: false, reason: "bad-order" };
		}
	}
	while (game.tick < ticks && game.phase !== "over") {
		stepDefence(game);
	}
	return {
		barn: game.barn,
		destroyed: game.destroyed,
		held: game.held,
		ok: true,
	};
}
