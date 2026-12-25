/**
 * Smissmas Sleigh Run: the game itself, sixty ticks a second. The browser
 * steps it while the player flies; the server steps it again from the same
 * seed and the same moves (./sleigh-replay) and counts only what that says.
 * It uses nothing but +, -, * and /, which every device works out alike. Zod
 * free.
 */
import {
	makeSleighCourse,
	type SleighItem,
	type SleighItemKind,
} from "./sleigh-course";
import {
	AIM,
	comboTimes,
	HAZARDS,
	PICKUPS,
	POINTS,
	SLEIGH,
	speedAt,
} from "./sleigh-rules";
import type {
	SleighDrop,
	SleighGame,
	SleighGrade,
	SleighHurt,
	SleighLoad,
	SleighRocket,
	SleighThief,
} from "./sleigh-state";

const DT = 1 / SLEIGH.rate;
/** How hard the sleigh goes after the steering, and its limits. */
const CHASE = 9;
const TURN_SPEED = 17;
const TURN_FORCE = 120;
/** The sleigh is this long: it hits what is a little ahead and beside it. */
const NOSE = 1.6;

/** Where the sleigh is at the end of everything. */
export const TREE_Z = SLEIGH.routeLength + SLEIGH.dashLength;

const clamp = (value: number, least: number, most: number) =>
	Math.max(least, Math.min(most, value));
const near = (dx: number, dy: number, radius: number) =>
	dx * dx + dy * dy < radius * radius;

export function newSleighGame(seed: number): SleighGame {
	const items = makeSleighCourse(seed);
	return {
		boost: 0,
		delivered: 0,
		drops: [],
		events: [],
		finished: false,
		hearts: SLEIGH.hearts,
		items,
		mostCombo: 1,
		next: 0,
		perfect: 0,
		phase: "route",
		presents: SLEIGH.presents.first,
		rockets: [],
		safe: 0,
		score: 0,
		seed,
		shield: false,
		speed: SLEIGH.speed.first,
		spent: new Uint8Array(items.length),
		star: 0,
		streak: 0,
		target: { x: 0, y: 3.5 },
		thieves: [],
		threw: -SLEIGH.throwTicks,
		thrown: 0,
		tick: 0,
		vx: 0,
		vy: 0,
		x: 0,
		y: 3.5,
		z: 0,
	};
}

/** Steers to a spot, kept inside the street. */
export function steerSleigh(game: SleighGame, x: number, y: number) {
	const { high, low, side } = SLEIGH.reach;
	game.target.x = clamp(x, -side, side);
	game.target.y = clamp(y, low, high);
}

/** Where a present thrown now would land. */
export const landingZ = (game: SleighGame): number =>
	game.z + game.speed * SLEIGH.fallTicks * DT;

const isChimney = ({ kind }: SleighItem) =>
	kind === "chimney" || kind === "naughty";

/** The chimney a throw at this spot would go into, and how well. */
export function aimAt(
	game: SleighGame,
	x: number,
	z: number
): { grade: "hit" | "perfect"; item: number } | null {
	let best: { grade: "hit" | "perfect"; item: number } | null = null;
	let least = Number.POSITIVE_INFINITY;
	const along = game.speed * DT;
	for (let index = game.next; index < game.items.length; index += 1) {
		const item = game.items[index] as SleighItem;
		if (item.z > z + along * AIM.hit.ticks) {
			break;
		}
		if (!isChimney(item) || game.spent[index]) {
			continue;
		}
		const ticks = Math.abs(item.z - z) / along;
		const across = Math.abs(item.x - x);
		if (
			ticks <= AIM.hit.ticks &&
			across <= AIM.hit.across &&
			ticks / AIM.hit.ticks + across / AIM.hit.across < least
		) {
			least = ticks / AIM.hit.ticks + across / AIM.hit.across;
			best = {
				grade:
					ticks <= AIM.perfect.ticks && across <= AIM.perfect.across
						? "perfect"
						: "hit",
				item: index,
			};
		}
	}
	return best;
}

/** Whether a throw counts now: not too soon after the last one, and with a
 * present left. */
export function canThrow(game: SleighGame, load: SleighLoad): boolean {
	return (
		game.phase === "route" &&
		game.tick - game.threw >= SLEIGH.throwTicks &&
		(load === "coal" || game.presents > 0)
	);
}

/** Throws a present or a lump of coal; answers whether it did. */
export function throwLoad(game: SleighGame, load: SleighLoad): boolean {
	if (!canThrow(game, load)) {
		if (load === "present" && game.presents === 0 && game.phase === "route") {
			game.events.push({ kind: "empty" });
		}
		return false;
	}
	const { x, y, z } = game;
	const target = landingZ(game);
	const aim = aimAt(game, x, target);
	const item = aim ? (game.items[aim.item] as SleighItem) : null;
	let grade: SleighGrade = "miss";
	if (aim && item) {
		const wants: SleighLoad = item.kind === "naughty" ? "coal" : "present";
		grade = wants === load ? aim.grade : "wrong";
		game.spent[aim.item] = 1;
	}
	if (load === "present") {
		game.presents -= 1;
	}
	game.threw = game.tick;
	game.thrown += 1;
	game.drops.push({
		from: { x, y, z },
		grade,
		id: game.thrown,
		item: aim?.item ?? -1,
		lands: game.tick + SLEIGH.fallTicks,
		load,
		thrown: game.tick,
		// What goes in goes in: it does not land beside its chimney.
		x: item?.x ?? x,
		z: item?.z ?? target,
	});
	game.events.push({ kind: "drop", load });
	return true;
}

/** Points with the combo and the star; answers what was added. */
function earn(game: SleighGame, base: number): number {
	const points = base * comboTimes(game.streak) * (game.star > 0 ? 2 : 1);
	game.score += points;
	return points;
}

const basePoints = (load: SleighLoad, perfect: boolean) => {
	if (load === "coal") {
		return perfect ? POINTS.coalPerfect : POINTS.coal;
	}
	return perfect ? POINTS.perfect : POINTS.deliver;
};

function land(game: SleighGame, drop: SleighDrop) {
	const { grade, item, load, x, z } = drop;
	let points = 0;
	if (grade === "hit" || grade === "perfect") {
		const before = comboTimes(game.streak);
		game.streak += 1;
		game.delivered += 1;
		game.perfect += grade === "perfect" ? 1 : 0;
		const times = comboTimes(game.streak);
		points = earn(
			game,
			basePoints(load, grade === "perfect") +
				(game.boost > 0 ? POINTS.boosted : 0)
		);
		if (times > before) {
			game.mostCombo = Math.max(game.mostCombo, times);
			game.events.push({ kind: "combo", times });
		}
	} else {
		game.streak = 0;
	}
	game.events.push({ grade, item, kind: "land", load, points, x, z });
}

function hurt(game: SleighGame, by: SleighHurt, item: number) {
	if (game.safe > 0) {
		return;
	}
	game.safe = SLEIGH.safeTicks;
	if (game.shield) {
		game.shield = false;
		game.events.push({ by, item, kind: "shield" });
		return;
	}
	game.hearts -= 1;
	game.streak = 0;
	game.events.push({ by, item, kind: "hurt" });
	if (game.hearts <= 0) {
		game.phase = "over";
		game.events.push({ kind: "lost" });
	}
}

function pickUp(game: SleighGame, index: number, what: SleighItemKind) {
	game.spent[index] = 1;
	const load = (count: number) => {
		game.presents = Math.min(SLEIGH.presents.most, game.presents + count);
	};
	switch (what) {
		case "boost":
			game.boost = PICKUPS.boostTicks;
			break;
		case "gift":
			load(PICKUPS.giftPresents);
			earn(game, POINTS.gift);
			break;
		case "sack":
			load(PICKUPS.sackPresents);
			break;
		case "shield":
			game.shield = true;
			break;
		default:
			game.star = PICKUPS.starTicks;
			break;
	}
	game.events.push({ item: index, kind: "pickup", what });
}

/** What happens to an item the sleigh is next to. */
function touch(game: SleighGame, index: number, item: SleighItem) {
	const dx = item.x - game.x;
	switch (item.kind) {
		case "chimney":
		case "naughty":
		case "thief":
		case "turret":
			return;
		case "tower":
			if (Math.abs(dx) < HAZARDS.tower.radius) {
				game.spent[index] = 1;
				hurt(game, "tower", index);
			}
			return;
		case "stack":
			if (Math.abs(dx) < HAZARDS.stack.radius && game.y < HAZARDS.stack.top) {
				game.spent[index] = 1;
				hurt(game, "stack", index);
			}
			return;
		default:
			if (near(dx, item.y - game.y, PICKUPS.radius)) {
				pickUp(game, index, item.kind);
			}
	}
}

/** A sentry fires, a thief sets off. */
function wake(game: SleighGame, index: number, item: SleighItem) {
	const away = item.z - game.z;
	if (item.kind === "turret" && away < HAZARDS.rocket.sees) {
		game.spent[index] = 1;
		game.rockets.push({
			fired: game.tick,
			from: { x: item.x, z: item.z },
			id: index,
			lands: game.tick + HAZARDS.rocket.ticks,
			x: game.x,
			y: game.y,
		});
		game.events.push({ id: index, item: index, kind: "fire" });
	}
	if (item.kind === "thief" && away < HAZARDS.thief.sees) {
		game.spent[index] = 1;
		game.thieves.push({ item: index, x: item.x, y: item.y });
	}
}

/** Everything of the route that is within reach of the sleigh. */
function meet(game: SleighGame, before: number) {
	const { items } = game;
	while (
		game.next < items.length &&
		(items[game.next] as SleighItem).z < game.z - 2
	) {
		game.next += 1;
	}
	for (let index = game.next; index < items.length; index += 1) {
		const item = items[index] as SleighItem;
		if (item.z > game.z + HAZARDS.rocket.sees) {
			break;
		}
		if (game.spent[index]) {
			continue;
		}
		wake(game, index, item);
		// Between the last tick and this one its nose went past the item.
		if (item.z <= game.z + NOSE && item.z >= before) {
			touch(game, index, item);
			if (game.phase === "over") {
				return;
			}
		}
	}
}

function stepRockets(game: SleighGame) {
	if (game.rockets.length === 0) {
		return;
	}
	const flying: SleighRocket[] = [];
	for (const rocket of game.rockets) {
		if (game.tick < rocket.lands) {
			flying.push(rocket);
			continue;
		}
		const { id, x, y } = rocket;
		game.events.push({ id, kind: "burst", x, y });
		if (near(x - game.x, y - game.y, HAZARDS.rocket.radius)) {
			hurt(game, "rocket", id);
		}
	}
	game.rockets = flying;
}

/** A thief drifts to the sleigh, and takes presents or is rammed. */
function stepThieves(game: SleighGame) {
	if (game.thieves.length === 0) {
		return;
	}
	const step = HAZARDS.thief.speed * DT;
	const left: SleighThief[] = [];
	for (const thief of game.thieves) {
		const { z } = game.items[thief.item] as SleighItem;
		thief.x += clamp(game.x - thief.x, -step, step);
		thief.y += clamp(game.y - thief.y, -step, step);
		if (z > game.z + NOSE) {
			left.push(thief);
			continue;
		}
		if (!near(thief.x - game.x, thief.y - game.y, HAZARDS.thief.radius)) {
			continue;
		}
		if (game.boost > 0) {
			const points = earn(game, POINTS.ram);
			game.events.push({ item: thief.item, kind: "ram", points });
		} else if (game.shield) {
			game.shield = false;
			game.events.push({ by: "thief", item: thief.item, kind: "shield" });
		} else {
			const lost = Math.min(game.presents, HAZARDS.thief.steals);
			game.presents -= lost;
			game.events.push({ item: thief.item, kind: "steal", lost });
		}
	}
	game.thieves = left;
}

/** Under the tree: every present and every heart that is left counts. */
function arrive(game: SleighGame) {
	const { hearts, presents } = game;
	const points =
		(presents * POINTS.finalPresent + hearts * POINTS.finalHeart) *
		(game.star > 0 ? 2 : 1);
	game.score += points;
	game.finished = true;
	game.phase = "over";
	game.events.push({ hearts, kind: "tree", points, presents });
}

function steer(game: SleighGame) {
	const force = TURN_FORCE * DT;
	const want = (gap: number) => clamp(gap * CHASE, -TURN_SPEED, TURN_SPEED);
	game.vx += clamp(want(game.target.x - game.x) - game.vx, -force, force);
	game.vy += clamp(want(game.target.y - game.y) - game.vy, -force, force);
	game.x += game.vx * DT;
	game.y += game.vy * DT;
}

/** Plays one tick. What happened in it is in `events` until the next. */
export function stepSleigh(game: SleighGame) {
	game.events = [];
	if (game.phase === "over") {
		return;
	}
	game.tick += 1;
	game.boost = Math.max(0, game.boost - 1);
	game.star = Math.max(0, game.star - 1);
	game.safe = Math.max(0, game.safe - 1);
	steer(game);
	const wanted = speedAt(game.z) * (game.boost > 0 ? PICKUPS.boostSpeed : 1);
	game.speed += clamp(wanted - game.speed, -0.5, 0.5);
	const before = game.z;
	game.z += game.speed * DT;
	if (game.drops.length > 0) {
		const landed = game.drops.filter(({ lands }) => lands <= game.tick);
		if (landed.length > 0) {
			game.drops = game.drops.filter(({ lands }) => lands > game.tick);
			for (const drop of landed) {
				land(game, drop);
			}
		}
	}
	stepRockets(game);
	if (over(game)) {
		return;
	}
	stepThieves(game);
	meet(game, before);
	if (over(game)) {
		return;
	}
	if (game.phase === "route" && game.z >= SLEIGH.routeLength) {
		game.phase = "dash";
		game.events.push({ kind: "dash" });
	}
	if (game.z >= TREE_Z) {
		arrive(game);
	}
}

const over = ({ phase }: SleighGame) => phase === "over";
