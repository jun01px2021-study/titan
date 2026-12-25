// Where everything on the dodgeball court is, and when: the camera, the
// flights of the rocket and the poses of the Pyros. living-dodgeball.ts draws
// them (#1836).
import { part, soft } from "./living-parts";

/** From the pixels of a cell to those of the layers, as `setTransform`. */
export type Placed = readonly [
	a: number,
	b: number,
	c: number,
	d: number,
	e: number,
	f: number,
];
export type Place = readonly [x: number, y: number, z: number];
export type Side = "blu" | "red";

export interface CourtView {
	/** The camera: pixels for one unit at one unit, and which way it looks. */
	lens: number;
	pitch: number;
	/** The two Pyros: `matrix` in tools/theme-art. */
	placed: Readonly<Record<Side, Placed>>;
	tall: number;
	wide: number;
	yaw: number;
}

export const VIEWS: Readonly<Record<"banner" | "page", CourtView>> = {
	banner: {
		lens: 1280.4,
		pitch: 6.8,
		placed: {
			blu: [0.8049, 0.0551, -0.0407, 0.7315, 1268.5, 181],
			red: [0.7423, -0.0401, 0.0291, 0.7029, 353.6, 195.4],
		},
		tall: 432,
		wide: 1728,
		yaw: 93,
	},
	page: {
		lens: 2058.2,
		pitch: 5,
		placed: {
			blu: [1.2417, 0.0758, -0.0409, 1.1558, 1571.4, 654.6],
			red: [1.2437, -0.0778, 0.0413, 1.1571, 88.9, 684.7],
		},
		tall: 1296,
		wide: 2073,
		yaw: 90,
	},
};

/** One cell of each sheet, and how many are in a row. */
export const CELLS: Readonly<
	Record<Side, readonly [wide: number, tall: number]>
> = {
	blu: [317, 282],
	red: [319, 284],
};
export const ACROSS = 5;

/** The court, in units: the eye, the launcher, and where each side meets the
 * rocket. x goes to the right, y away, z up. */
const EYE = [0, -380, 128] as const;
export const MUZZLE: Place = [-34, 424, 170];
export const LAMPS: readonly Place[] = [
	[-42, 372, 16],
	[0, 366, 16],
	[42, 372, 16],
];
export const MEETS: Readonly<Record<Side, Place>> = {
	blu: [136, 120, 50],
	red: [-132, 108, 50],
};
/** How a round ends: BLU is too late, or both blow at once. */
export type Ending = "boom" | "clash";
export const ENDS: Readonly<Record<Ending, Place>> = {
	boom: [160, 112, 40],
	clash: [14, 210, 70],
};
/** Which way each side blows. */
export const BLOWS: Readonly<Record<Side, number>> = { blu: -1, red: 1 };
export const TEAM: Readonly<Record<Side, string>> = {
	blu: "#59a8ff",
	red: "#ff5a30",
};

/** Seconds of each flight, each a little faster, and how it bends: to the
 * back and up. */
const FLIGHTS = [
	{ back: -40, long: 1.7, up: 120 },
	{ back: 46, long: 1.3, up: 62 },
	{ back: 150, long: 1.08, up: 34 },
	{ back: 10, long: 0.9, up: 84 },
	{ back: 110, long: 0.74, up: 22 },
	{ back: 40, long: 0.62, up: 56 },
	{ back: 70, long: 0.52, up: 26 },
	{ back: 30, long: 0.46, up: 30 },
] as const;
/** When each flight starts, and when the last one ends. */
const STARTS = FLIGHTS.map((_, i) =>
	FLIGHTS.slice(0, i).reduce((sum, { long }) => sum + long, 0)
);
export const END = FLIGHTS.reduce((sum, { long }) => sum + long, 0);
/** The launcher blinks this long before it fires. */
export const WARN = 1.5;
export const LIFE = END + 3;
/** Seconds between two rounds. */
export const WAIT = [5, 9] as const;

/** The poses of a Pyro around the moment it blows, and when it is hit. */
const BLOW = [
	[-0.34, 0],
	[-0.2, 2],
	[-0.07, 3],
	[0.03, 3],
	[0.09, 4],
	[0.17, 5],
	[0.28, 6],
	[0.4, 7],
	[0.5, 0],
] as const;
const HIT = [
	[-0.22, 0],
	[-0.12, 2],
	[-0.02, 3],
	[0.07, 8],
	[0.45, 8],
	[0.75, 9],
	[1.2, 9],
	[1.6, 0],
] as const;

const rad = (degrees: number) => (degrees * Math.PI) / 180;
export const sideOf = (flight: number): Side =>
	flight % 2 === 0 ? "red" : "blu";

/** Where a place of the court is on the layers, and how large a unit is. */
export const seen = (view: CourtView, [x, y, z]: Place) => {
	const [yaw, pitch] = [rad(view.yaw), rad(view.pitch)];
	const [dx, dy, dz] = [x - EYE[0], y - EYE[1], z - EYE[2]];
	const ahead = dx * Math.cos(yaw) + dy * Math.sin(yaw);
	const far = Math.max(60, ahead * Math.cos(pitch) - dz * Math.sin(pitch));
	const up = ahead * Math.sin(pitch) + dz * Math.cos(pitch);
	const right = dx * Math.sin(yaw) - dy * Math.cos(yaw);
	return {
		unit: view.lens / far,
		x: view.wide / 2 + (right * view.lens) / far,
		y: view.tall / 2 - (up * view.lens) / far,
	};
};

/** Which flight it is `age` seconds after the shot. */
export const flightAt = (age: number) =>
	Math.max(
		0,
		STARTS.findLastIndex((start) => age >= start)
	);

/** Where the rocket is `age` seconds after the shot. */
export const rocketAt = (age: number, ending: Ending): Place => {
	const flight = flightAt(age);
	const { back, long, up } = FLIGHTS[flight] ?? FLIGHTS[0];
	const gone = part((age - (STARTS[flight] ?? 0)) / long);
	const from = flight === 0 ? MUZZLE : MEETS[sideOf(flight - 1)];
	const to =
		flight === FLIGHTS.length - 1 ? ENDS[ending] : MEETS[sideOf(flight)];
	const bend = Math.sin(Math.PI * gone);
	return [
		from[0] + (to[0] - from[0]) * gone,
		from[1] + (to[1] - from[1]) * gone + back * bend,
		from[2] + (to[2] - from[2]) * gone + up * bend,
	];
};

/** When each side blows, in seconds after the shot. */
export const BLOWN = FLIGHTS.slice(1).map((_, i) => ({
	at: STARTS[i + 1] ?? 0,
	side: sideOf(i),
}));

/** The two poses between which a Pyro is, and how far on it is. */
const poseIn = (
	keys: readonly (readonly [at: number, pose: number])[],
	age: number
) => {
	const next = keys.findIndex(([at]) => age < at);
	const [start, from] = keys[next - 1] ?? [0, 0];
	const [end, to] = keys[next] ?? [1, 0];
	return next > 0
		? { from, more: soft((age - start) / (end - start)), to }
		: { from: 0, more: 0, to: 0 };
};
export const poseOf = (side: Side, age: number, ending: Ending) => {
	if ((side === "blu" || ending === "clash") && age > END - 0.22) {
		return poseIn(HIT, age - END);
	}
	const blow = BLOWN.find(
		({ at, side: own }) => own === side && age > at - 0.34 && age < at + 0.5
	);
	return poseIn(BLOW, blow ? age - blow.at : -1);
};
