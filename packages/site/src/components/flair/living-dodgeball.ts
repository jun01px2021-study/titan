// The dodgeball court (#1836), an act of living-stage.ts. Two Pyros wait on
// each side of a rocket launcher. Now and then it blinks and fires: the rocket
// curves to RED, a blow of air sends it back to BLU, and so on, faster each
// time, until one is too late and it ends in a blast. By day a low sun shines
// over the court, by night the floodlights are on. The pictures are drawn by
// tools/theme-art.
import {
	ACROSS,
	BLOWN,
	BLOWS,
	CELLS,
	END,
	ENDS,
	type Ending,
	flightAt,
	LAMPS,
	LIFE,
	MEETS,
	MUZZLE,
	type Place,
	type Placed,
	poseOf,
	rocketAt,
	type Side,
	seen,
	sideOf,
	TEAM,
	VIEWS,
	WAIT,
	WARN,
} from "./living-dodgeball-court";
import {
	artOf,
	between,
	DOT,
	dotOf,
	lightsOf,
	motes,
	part,
	repeat,
	soft,
	stamp,
	swell,
	wipe,
} from "./living-parts";
import { createStage, type LivingShow, present } from "./living-stage";

type Pen = CanvasRenderingContext2D;

/** The act's own pictures, by day or by night. */
export const dodgeballArt = (night: boolean) => {
	const mode = night ? "night" : "day";
	return {
		blu: `/themes/dodgeball-court/blu-${mode}.webp`,
		red: `/themes/dodgeball-court/red-${mode}.webp`,
		rocket: `/themes/dodgeball-court/rocket-${mode}.webp`,
	};
};

/** A soft cloud, drawn once: white in the middle, nothing at its edge. */
const puffOf = (colour: string) => {
	const puff = document.createElement("canvas");
	puff.width = 96;
	puff.height = 96;
	const pen = puff.getContext("2d");
	for (let i = 0; pen && i < 9; i += 1) {
		const [far, turn] = [i === 0 ? 0 : 17, i * 0.785];
		const x = 48 + Math.cos(turn) * far;
		const y = 48 + Math.sin(turn) * far;
		const wide = i % 2 === 0 ? 30 : 23;
		const light = pen.createRadialGradient(x, y, 0, x, y, wide);
		light.addColorStop(0, colour);
		// Not "transparent": that is black, and would make a dark rim.
		light.addColorStop(1, `${colour}00`);
		pen.globalAlpha = 0.34;
		pen.fillStyle = light;
		pen.fillRect(0, 0, 96, 96);
	}
	return puff;
};
const PUFF = [0, 0, 96, 96] as const;

/** Where the parts of the blast fly: always the same, so it can be drawn from
 * its age alone. */
const PARTS = Array.from({ length: 15 }, (_, i) => {
	const turn = i * 2.4;
	const far = 0.35 + 0.65 * ((i * 0.618) % 1);
	return {
		far,
		x: Math.cos(turn) * far,
		y: Math.sin(turn * 1.3) * 0.3,
		z: Math.abs(Math.sin(turn)) * far,
	};
});

function drawCell(
	pen: Pen,
	sheet: HTMLImageElement,
	side: Side,
	placed: Placed,
	{ alpha, breath, cell }: { alpha: number; breath: number; cell: number }
) {
	const [wide, tall] = CELLS[side];
	pen.save();
	pen.globalAlpha = part(alpha);
	pen.transform(...placed);
	// It breathes: the boots stay, the head goes up and down.
	pen.translate(0, tall);
	pen.transform(1, 0, breath * 0.4, 1 + breath, 0, 0);
	pen.drawImage(
		sheet,
		(cell % ACROSS) * wide,
		Math.floor(cell / ACROSS) * tall,
		wide,
		tall,
		0,
		-tall,
		wide,
		tall
	);
	pen.restore();
}

/** One pose, faded into the next. The one under it stays whole, so nothing
 * shows through. */
function drawPyro(
	pen: Pen,
	sheet: HTMLImageElement,
	side: Side,
	placed: Placed,
	{ age, breath, ending }: { age: number; breath: number; ending: Ending }
) {
	const { from, more, to } = poseOf(side, age, ending);
	const under = more < 0.5 ? 1 : 2 - 2 * more;
	drawCell(pen, sheet, side, placed, { alpha: under, breath, cell: from });
	if (more > 0.01) {
		drawCell(pen, sheet, side, placed, { alpha: 2 * more, breath, cell: to });
	}
}

export function createLivingShow(
	root: HTMLElement,
	{ banner }: { banner: boolean }
): LivingShow {
	const stage = createStage(root);
	const view = VIEWS[banner ? "banner" : "page"];
	const few = banner || stage.touch;
	const art = artOf(stage, dodgeballArt);
	const lights = lightsOf(root, ["lamp-a", "boom", "clash"]);
	const next = repeat(WAIT, 2.4);
	const dots = {
		blu: dotOf(TEAM.blu),
		fire: dotOf("#ff9a3c"),
		lamp: dotOf("#ffb02e"),
		red: dotOf(TEAM.red),
	};
	const puffs = {
		air: puffOf("#eef6ff"),
		dark: puffOf("#6a5a50"),
		flame: puffOf("#f0701c"),
		smoke: puffOf("#c9c4bd"),
	};
	/** When the rocket leaves the launcher. */
	let shot: number | undefined;
	let ending: Ending = "boom";

	const dust = motes({
		by: () => [
			between([-0.04, 0.06]) * view.wide,
			between([-0.05, 0.03]) * view.tall,
		],
		colour: "#ffe6bd",
		every: few ? [0.3, 0.5] : [0.12, 0.22],
		from: () => [
			between([0.02, 0.98]) * view.wide,
			between([0.1, 0.85]) * view.tall,
		],
		life: [6, 12],
		sway: 7,
		wide: [2.5, 6],
	});
	const sparks = motes({
		by: () => {
			const turn = between([-3.3, 0.2]);
			const far = between([0.04, 0.12]) * view.wide;
			return [Math.cos(turn) * far, Math.sin(turn) * far];
		},
		colour: "#ffb257",
		every: [1e9, 1e9],
		from: () => {
			const { x, y } = seen(view, ENDS[ending]);
			return [x, y];
		},
		life: [0.5, 1.3],
		sway: 1,
		wide: [5, 11],
	});
	let burst = true;

	/** One soft round picture at a place of the court, `wide` units across. */
	const put = (
		pen: Pen,
		sheet: HTMLCanvasElement,
		place: Place,
		{ alpha, turn = 0, wide }: { alpha: number; turn?: number; wide: number }
	) => {
		const { unit, x, y } = seen(view, place);
		const cell = sheet.width === DOT[2] ? DOT : PUFF;
		stamp(pen, sheet, cell, { alpha, turn, wide: wide * unit, x, y });
	};

	/** The smoke it leaves, and the glow of the side that sent it. */
	const drawTrail = (pen: Pen, age: number) => {
		for (let gone = 1.3; gone > 0.05; gone -= few ? 0.1 : 0.06) {
			const then = age - gone;
			if (then > 0 && then < END) {
				const [x, y, z] = rocketAt(then, ending);
				put(pen, puffs.smoke, [x, y, z + gone * 9], {
					alpha: 0.42 * (1 - gone / 1.3) ** 1.4,
					turn: then * 5,
					wide: 9 + gone * 22,
				});
			}
		}
		pen.save();
		pen.globalCompositeOperation = "lighter";
		for (let gone = 0.34; gone > 0.02; gone -= 0.007) {
			const then = age - gone;
			if (then > 0 && then < END) {
				const flight = flightAt(then);
				const dot = flight === 0 ? dots.fire : dots[sideOf(flight - 1)];
				put(pen, dot, rocketAt(then, ending), {
					alpha: 0.62 * (1 - gone / 0.36) ** 1.3,
					wide: 21 + gone * 16,
				});
			}
		}
		pen.restore();
	};

	const drawRocket = (pen: Pen, sheet: HTMLImageElement, age: number) => {
		const at = rocketAt(age, ending);
		const here = seen(view, at);
		const before = seen(view, rocketAt(Math.max(0, age - 0.03), ending));
		const after = seen(view, rocketAt(age + 0.004, ending));
		const turn = Math.atan2(after.y - before.y, after.x - before.x);
		const flight = flightAt(age);
		const glow = flight === 0 ? dots.fire : dots[sideOf(flight - 1)];
		const { naturalHeight: tall, naturalWidth: wide } = sheet;
		stamp(pen, sheet, [0, 0, wide, tall], {
			turn,
			wide: here.unit * 50,
			x: here.x,
			y: here.y,
		});
		pen.save();
		pen.globalCompositeOperation = "lighter";
		put(pen, glow, at, { alpha: 0.4, wide: 96 });
		const flame = here.unit * -26;
		stamp(pen, dots.fire, DOT, {
			alpha: 0.95,
			wide: here.unit * (26 + 4 * Math.sin(age * 70)),
			x: here.x + Math.cos(turn) * flame,
			y: here.y + Math.sin(turn) * flame,
		});
		pen.restore();
	};

	/** The air a Pyro blows: rings that grow, and a cloud before them. */
	const drawAir = (pen: Pen, side: Side, gone: number) => {
		const way = BLOWS[side];
		const [x, y, z] = MEETS[side];
		for (const [i, late] of [0, 0.12, 0.24].entries()) {
			const on = part((gone - late) / 0.76);
			if (on <= 0 || on >= 1) {
				continue;
			}
			const far = way * (-8 + 54 * soft(on));
			const ring = seen(view, [x + far, y, z]);
			pen.save();
			pen.globalAlpha = 0.5 * (1 - on) * soft(on * 6);
			pen.strokeStyle = "#f2f8ff";
			pen.lineWidth = Math.max(1.5, ring.unit * (3.6 - 2 * on));
			pen.beginPath();
			const wide = ring.unit * (7 + 24 * on);
			pen.ellipse(ring.x, ring.y, wide * 0.4, wide, 0, 0, 6.29);
			pen.stroke();
			pen.restore();
			put(pen, puffs.air, [x + far * 0.8, y, z + (i - 1) * 9], {
				alpha: (1 - on) * soft(on * 6),
				turn: i * 2 + on,
				wide: 26 + 52 * on,
			});
		}
	};

	/** The blast: fire that turns into smoke, and a glow around it. */
	const drawBlast = (pen: Pen, age: number) => {
		const end = ENDS[ending];
		const grow = 1 - (1 - part(age / 0.5)) ** 3;
		for (const [i, { far, x, y, z }] of PARTS.entries()) {
			const wide = 22 + 40 * grow * (1.2 - far * 0.5);
			const place: Place = [
				end[0] + x * 52 * grow,
				end[1] + y * 40 * grow,
				end[2] - 8 + z * 46 * grow + age * 13,
			];
			put(pen, puffs.dark, place, {
				alpha: 0.85 * swell(age, 2.5, 0.12, 2),
				turn: i + age * 0.3,
				wide: wide + age * 14,
			});
		}
		for (const [i, { far, x, y, z }] of PARTS.entries()) {
			const place: Place = [
				end[0] + x * 44 * grow,
				end[1] + y * 32 * grow,
				end[2] - 6 + z * 40 * grow,
			];
			put(pen, puffs.flame, place, {
				alpha: 0.8 * swell(age, 0.55 + 0.4 * far, 0.05, 0.5),
				turn: i * 2 - age,
				wide: (24 + 30 * grow) * (1.2 - far * 0.4),
			});
		}
		pen.save();
		pen.globalCompositeOperation = "lighter";
		put(pen, dots.fire, end, {
			alpha: 0.7 * swell(age, 0.5, 0.06, 0.44),
			wide: 70 + 30 * grow,
		});
		put(pen, dots.fire, end, {
			alpha: 0.3 * swell(age, 0.8, 0.06, 0.7),
			wide: 210,
		});
		pen.restore();
	};

	/** All that flies in one round: the rocket, the air and the blast. */
	const drawRound = (pen: Pen, sheet: HTMLImageElement, age: number) => {
		drawTrail(pen, age);
		for (const { at, side } of BLOWN) {
			const gone = (age - at + 0.03) / 0.5;
			if (gone > 0 && gone < 1) {
				drawAir(pen, side, gone);
			}
		}
		if (age > 0 && age < END) {
			drawRocket(pen, sheet, age);
		}
		if (age > END && age < END + 2.5) {
			drawBlast(pen, age - END);
		}
	};

	/** The lamps on the launcher: slow, and quicker before it fires. */
	const drawLauncher = (pen: Pen, age: number) => {
		const { clock, night } = stage;
		const warns = age > -WARN && age < 0.2;
		pen.save();
		pen.globalCompositeOperation = "lighter";
		for (const [i, place] of LAMPS.entries()) {
			const slow = soft(Math.sin(clock * 1.6 - i * 0.9) * 0.5 + 0.5);
			const quick = soft(Math.sin(age * 12.57) * 0.5 + 0.5);
			put(pen, dots.lamp, place, {
				alpha: (warns ? 0.35 + 0.65 * quick : 0.2 + 0.45 * slow) + 0.1,
				wide: (night ? 26 : 19) + (warns ? 10 * quick : 0),
			});
		}
		put(pen, dots.fire, MUZZLE, {
			alpha: swell(age, 0.45, 0.05, 0.38),
			wide: 70,
		});
		pen.restore();
		for (let i = 0; age > 0 && age < 2 && i < 5; i += 1) {
			const [x, y, z] = MUZZLE;
			put(pen, puffs.smoke, [x - i * 7, y, z + age * 16 + i * 5], {
				alpha: 0.5 * swell(age, 2, 0.1, 1.7),
				turn: i + age * 0.4,
				wide: 22 + age * 24,
			});
		}
	};

	const ageNow = () => (shot === undefined ? -9 : stage.clock - shot);

	return present(root, stage, {
		draw: () => {
			const { clock, night } = stage;
			const age = ageNow();
			const sun = 0.45 + 0.55 * soft(0.8 + Math.sin(clock * 0.23));
			const blast = swell(age - END, 1.3, 0.14, 1.1) * 0.55;
			lights([
				night ? soft((clock - 0.3) / 1.4) : sun,
				ending === "boom" ? blast : 0,
				ending === "clash" ? blast : 0,
			]);
			const pictures = art.now();
			const pen = wipe(stage, view.tall);
			if (!(pen && pictures)) {
				return;
			}
			drawLauncher(pen, age);
			for (const side of ["red", "blu"] as const) {
				const breath = 0.008 * Math.sin(clock * 1.7 + (side === "red" ? 0 : 2));
				drawPyro(pen, pictures[side], side, view.placed[side], {
					age,
					breath,
					ending,
				});
			}
			drawRound(pen, pictures.rocket, age);
			pen.globalCompositeOperation = "lighter";
			sparks.draw(pen, clock, 1);
			dust.draw(pen, clock, night ? 0.4 : 0.2 + 0.6 * sun);
		},
		load: art.load,
		move: () => {
			const { clock } = stage;
			const age = ageNow();
			dust.move(clock);
			sparks.move(clock);
			if (!burst && age > END) {
				burst = true;
				sparks.burst(clock, few ? 12 : 24);
			}
			if (age > LIFE) {
				shot = undefined;
				next.hold(clock, WAIT[0]);
			}
			if (shot === undefined && next.due(clock)) {
				shot = clock + WARN;
				burst = false;
				// A phone shows only the middle of the court.
				const narrow = !banner && root.clientWidth < root.clientHeight;
				ending = narrow || Math.random() < 0.4 ? "clash" : "boom";
			}
		},
		open: () => undefined,
		// Between two rounds only breath, dust and slow lamps move.
		rest: () => (shot === undefined && stage.clock > 2 ? 0.03 : 0),
	});
}
