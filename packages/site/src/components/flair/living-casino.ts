// The casino at night (#1836), an act of living-stage.ts. The neon sign
// flickers on, rows of bulbs shine in turn, and every few seconds someone pulls
// a lever: the reels turn and stop. Now and then all three machines stop at
// sevens: coins pour out and the hall lights up in slow waves. By day the sun
// comes in through the upper windows. The pictures are drawn by
// tools/theme-art, the machines by living-slots.ts.
import {
	artOf,
	between,
	lightsOf,
	motes,
	part,
	pick,
	repeat,
	soft,
	stamp,
	stutter,
	swell,
	wipe,
} from "./living-parts";
import {
	atRest,
	type CasinoView,
	drawLever,
	drawReels,
	inSight,
	type Play,
	placeOn,
	SLOTS,
	type SlotName,
	SPIN,
	seen,
	spinFrom,
} from "./living-slots";
import { createStage, type LivingShow, present } from "./living-stage";

const VIEWS: Readonly<Record<"banner" | "page", CasinoView>> = {
	banner: {
		lens: 602.8,
		pitch: -11.6,
		seen: {
			big: {
				lever: { at: [1049, 132, 57, 127], from: 0 },
				pane: [
					[1043, 285],
					[1042, 288],
					[944, 290],
					[943, 288],
					[941, 232],
					[944, 229],
					[1039, 226],
					[1040, 229],
				],
			},
			left: {
				lever: { at: [671, 300, 45, 104], from: 59 },
				pane: [
					[660, 430],
					[659, 431],
					[569, 431],
					[573, 391],
					[575, 389],
					[660, 387],
					[661, 388],
				],
			},
			right: {
				lever: { at: [1594, 279, 125, 153], from: 106 },
				pane: [
					[1590, 431],
					[1430, 431],
					[1428, 403],
					[1429, 401],
					[1584, 409],
					[1590, 430],
				],
			},
		},
		tall: 432,
		wide: 1728,
		yaw: 102,
	},
	page: {
		lens: 1104,
		pitch: -5,
		seen: {
			big: {
				lever: { at: [1149, 385, 80, 218], from: 0 },
				pane: [
					[1123, 651],
					[1122, 656],
					[951, 656],
					[949, 650],
					[949, 552],
					[951, 547],
					[1121, 547],
					[1123, 552],
				],
			},
			left: {
				lever: { at: [418, 671, 86, 195], from: 82 },
				pane: [
					[391, 925],
					[387, 938],
					[191, 955],
					[198, 845],
					[199, 844],
					[391, 836],
					[392, 837],
					[393, 841],
				],
			},
			right: {
				lever: { at: [1909, 659, 114, 228], from: 170 },
				pane: [
					[1881, 955],
					[1685, 938],
					[1681, 925],
					[1679, 841],
					[1680, 837],
					[1681, 836],
					[1873, 844],
					[1874, 845],
				],
			},
		},
		tall: 1296,
		wide: 2073,
		yaw: 90,
	},
};

const NAMES = ["big", "left", "right"] as const;
/** Seconds after the first machine that each one wins. */
const LATE: Readonly<Record<SlotName, number>> = {
	big: 0,
	left: 0.5,
	right: 0.9,
};

/** Seconds between two spins, and how many spins come before a win. */
const WAIT = [2.4, 4.6] as const;
const SPINS = [1, 3] as const;
/** How long the lights of a win last, and how long coins pour. */
const PARTY = 8.5;
const POUR = 3.4;
/** Seconds for one slow wave of light, and for one round of the bulbs. */
const WAVE = 1.7;
const ROUND = 2.4;

/** Coins, in units and seconds. */
const FLOOR = 480;
const PULL = 460;
const COIN = { cells: 10, life: 5.2, size: 80 } as const;
/** The mouth of a machine, in its own units. */
const TRAY = [0, 24, 13] as const;

interface Coin {
	at: [x: number, y: number, z: number];
	born: number;
	by: [x: number, y: number, z: number];
	spin: number;
	still: boolean;
	wide: number;
}

/** The act's own pictures, for the page or the banner, by day or by night. */
export const casinoArt = (banner: boolean) => (night: boolean) => ({
	coins: "/themes/casino-night/coins.webp",
	levers: `/themes/casino-night/${banner ? "banner-" : ""}levers-${night ? "night" : "day"}.webp`,
	reels: "/themes/casino-night/reels.webp",
});

/** A coin that jumps out of a machine, to the viewer and to both sides. */
function coinOf(name: SlotName, clock: number): Coin {
	const slot = SLOTS[name];
	const big = name === "big";
	const side = between([-9, 9]);
	const from = placeOn(slot, side, TRAY[1], TRAY[2]);
	const ahead = placeOn(slot, side * 1.7, TRAY[1] + 10, TRAY[2]);
	const far = Math.hypot(ahead[0] - from[0], ahead[1] - from[1]);
	const speed = big ? between([50, 230]) : between([25, 75]);
	return {
		at: [...from],
		born: clock,
		by: [
			((ahead[0] - from[0]) / far) * speed,
			((ahead[1] - from[1]) / far) * speed,
			big ? between([170, 330]) : between([90, 170]),
		],
		spin: between([6, 15]),
		still: false,
		wide: big ? between([17, 22]) : between([6, 7.5]),
	};
}

/** Moves a coin on: it falls, jumps a few times and lies still. */
function fall(coin: Coin, dt: number) {
	if (coin.still) {
		return;
	}
	const { at, by, wide } = coin;
	by[2] -= PULL * dt;
	at[0] += by[0] * dt;
	at[1] += by[1] * dt;
	at[2] += by[2] * dt;
	const ground = FLOOR + wide / 2;
	if (at[2] < ground && by[2] < 0) {
		at[2] = ground;
		coin.still = by[2] > -60;
		by[0] *= 0.6;
		by[1] *= 0.6;
		by[2] *= -0.38;
	}
}

function drawCoin(
	pen: CanvasRenderingContext2D,
	view: CasinoView,
	sheet: HTMLImageElement,
	coin: Coin,
	clock: number
) {
	const [x, y, z] = coin.at;
	const spot = seen(view, x, y, coin.still ? FLOOR + 1 : z);
	const under = seen(view, x, y, FLOOR);
	const wide = coin.wide * spot.unit;
	if (spot.x < -wide || spot.x > view.wide + wide) {
		return;
	}
	const age = clock - coin.born;
	const alpha = part((COIN.life - age) / 0.8) * inSight(x, y);
	const high = part((z - FLOOR) / 160);
	pen.save();
	// Its shadow: wide and faint while it is high up.
	pen.globalAlpha = alpha * 0.26 * (1 - high);
	pen.fillStyle = "#180a06";
	pen.beginPath();
	pen.ellipse(
		under.x,
		under.y + wide * 0.05,
		wide * (0.52 + 0.3 * high),
		wide * (0.15 + 0.08 * high),
		0,
		0,
		Math.PI * 2
	);
	pen.fill();
	const cell = coin.still ? 0 : Math.floor(age * coin.spin) % COIN.cells;
	pen.translate(spot.x, spot.y);
	pen.scale(1, coin.still ? 0.3 : 1);
	stamp(pen, sheet, [cell * COIN.size, 0, COIN.size, COIN.size], {
		alpha,
		turn: coin.still ? coin.spin : Math.sin(age * 5 + coin.spin) * 0.35,
		wide: wide * 1.25,
		x: 0,
		y: 0,
	});
	pen.restore();
}

/** The lamp on top of a machine that won. */
function drawBeacon(
	pen: CanvasRenderingContext2D,
	view: CasinoView,
	name: SlotName,
	power: number
) {
	const slot = SLOTS[name];
	const { unit, x, y } = seen(view, ...placeOn(slot, 0, 6, 73));
	const wide = unit * slot.size * 15;
	const light = pen.createRadialGradient(x, y, 0, x, y, wide);
	light.addColorStop(0, "rgb(255 246 214 / 0.95)");
	light.addColorStop(0.2, "rgb(255 206 110 / 0.6)");
	light.addColorStop(0.5, "rgb(255 178 74 / 0.16)");
	light.addColorStop(1, "rgb(255 178 74 / 0)");
	pen.save();
	pen.globalAlpha = part(power);
	pen.fillStyle = light;
	pen.fillRect(x - wide, y - wide, wide * 2, wide * 2);
	pen.restore();
}

/** How bright each row of bulbs is: the light goes from one to the next. */
const chaseAt = (turn: number) =>
	[0, 1, 2].map(
		(row) =>
			0.22 + 0.78 * soft(0.5 + 0.75 * Math.cos((turn - row / 3) * 2 * Math.PI))
	);

/** How much sun comes in: a cloud passes now and then. */
const sunAt = (clock: number) =>
	0.45 +
	0.55 * soft(0.8 + Math.sin(clock * 0.23) + 0.4 * Math.sin(clock * 0.61));

/** The light of a win: slow waves that never go quite dark. */
const waveAt = (age: number) =>
	swell(age, PARTY, 0.5, 1.6) *
	(0.62 - 0.38 * Math.cos((age / WAVE) * 2 * Math.PI));

export function createLivingShow(
	root: HTMLElement,
	{ banner }: { banner: boolean }
): LivingShow {
	const stage = createStage(root);
	const view = VIEWS[banner ? "banner" : "page"];
	const few = banner || stage.touch;
	const art = artOf(stage, casinoArt(banner));
	const lights = lightsOf(root, [
		"lamp-a",
		"neon",
		"chase-a",
		"chase-b",
		"chase-c",
		"win",
	]);
	const next = repeat(WAIT, 1.6);
	const flicker = repeat([12, 26]);
	const drop = repeat(few ? [0.04, 0.07] : [0.018, 0.034]);
	const plays: Record<SlotName, Play> = {
		big: atRest(),
		left: atRest(),
		right: atRest(),
	};
	const shown = NAMES.filter((name) => view.seen[name]);
	/** The spins still to come before a win. */
	let before = 1;
	/** When the large machine's lever is pulled for a win. */
	let won: number | undefined;
	let busy = 0;
	let lit = 0.25;
	let turn = 0;
	let coins: Coin[] = [];

	const dust = motes({
		by: () => [
			between([-0.05, 0.03]) * view.wide,
			between([-0.04, 0.05]) * view.tall,
		],
		colour: "#ffe9c4",
		every: few ? [0.35, 0.6] : [0.14, 0.26],
		from: () => [
			between([0.03, 0.97]) * view.wide,
			between([0.12, 0.8]) * view.tall,
		],
		life: [6, 12],
		sway: 7,
		wide: [2.5, 6],
	});

	/** Seconds since the large machine stopped at its sevens. */
	const party = () =>
		won === undefined ? -1 : Math.max(-1, stage.clock - won - SPIN);

	/** Pulls the levers that are due. */
	const pull = (clock: number) => {
		if (won !== undefined || clock < busy || !next.due(clock)) {
			return;
		}
		if (before > 0) {
			before -= 1;
			const name = pick(shown);
			if (name) {
				plays[name] = spinFrom(plays[name], clock, false);
			}
			busy = clock + SPIN;
			next.hold(clock, SPIN + WAIT[0]);
			return;
		}
		won = clock;
		before = Math.round(between(SPINS));
		for (const name of NAMES) {
			plays[name] = spinFrom(plays[name], clock + LATE[name], true);
		}
	};

	/** Coins come out of each machine once it has stopped. */
	const pour = (clock: number) => {
		if (!drop.due(clock)) {
			return;
		}
		for (const name of shown) {
			const age = party() - LATE[name];
			const small = name !== "big";
			if (age > 0 && age < POUR && !(small && Math.random() < 0.6)) {
				coins.push(coinOf(name, clock));
			}
		}
	};

	return present(root, stage, {
		draw: () => {
			const { clock, night } = stage;
			const wave = party() > 0 ? waveAt(party()) : 0;
			const power = stutter(clock - lit);
			lights([
				night ? 0.3 + 0.7 * soft(clock / 1.4) : sunAt(clock),
				night ? power : 0.4 + 0.6 * power,
				...chaseAt(turn).map((row) => row * soft((clock - 0.5) / 0.8)),
				wave,
			]);
			const now = art.now();
			const pen = wipe(stage, view.tall);
			if (!(pen && now)) {
				return;
			}
			for (const name of shown) {
				const play = plays[name];
				drawReels(pen, view, now.reels, { clock, name, play });
				drawLever(pen, view, now.levers, { clock, name, play });
			}
			for (const name of wave > 0.01 ? shown : []) {
				drawBeacon(pen, view, name, wave);
			}
			// The farthest coin first.
			for (const coin of coins.sort((a, b) => b.at[1] - a.at[1])) {
				drawCoin(pen, view, now.coins, coin, clock);
			}
			dust.draw(pen, clock, night ? 0.25 : 0.15 + 0.55 * sunAt(clock));
		},
		load: art.load,
		move: (dt) => {
			const { clock, night } = stage;
			dust.move(clock);
			// The bulbs go round faster while the coins pour.
			turn += (dt / ROUND) * (party() > 0 && party() < PARTY ? 1.7 : 1);
			if (night && won === undefined && flicker.due(clock)) {
				lit = clock;
			}
			pull(clock);
			pour(clock);
			for (const coin of coins) {
				fall(coin, dt);
			}
			coins = coins.filter(({ born }) => clock - born < COIN.life);
			if (party() > PARTY && coins.length === 0) {
				won = undefined;
				next.hold(clock, WAIT[1]);
			}
		},
		open: () => undefined,
		// Between two spins only the bulbs, clouds and dust move, all slowly.
		rest: () =>
			won !== undefined || stage.clock < busy || stage.clock - lit < 1
				? 0
				: 0.04,
	});
}
