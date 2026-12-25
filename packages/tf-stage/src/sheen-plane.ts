// Where a killstreak's sheen lies on a weapon. The game lays the picture of
// the running band flat over the weapon's longest side and stretches it to fit
// (CProxyAnimatedWeaponSheen in c_tf_player.cpp, Source SDK 2013), so every
// weapon gets one band from end to end, whatever its own texture layout.

/** Points as x, y and z in turn. */
export type Points = Float32Array;

/** The two axes of the model (0 is x) the picture lies along, and the side it
 * covers: where it starts and how far it goes on each. */
export interface SheenPlane {
	from: readonly [number, number];
	size: readonly [number, number];
	u: number;
	v: number;
}

/** The lowest value and the length of one axis over all of the points. */
function span(points: readonly Points[], axis: number) {
	let low = Number.POSITIVE_INFINITY;
	let high = Number.NEGATIVE_INFINITY;
	for (const list of points) {
		for (let at = axis; at < list.length; at += 3) {
			const value = list[at] ?? 0;
			low = Math.min(low, value);
			high = Math.max(high, value);
		}
	}
	return { from: low, size: high - low };
}

/**
 * The plane the game picks for a model, from its points in the model's own
 * space. The game's code reads the box round the model as length (the model's
 * z), width (x) and height (y), and picks by the longest. For a wide one it
 * measures the side by width and length but lays the picture by z and x: it
 * runs off the edge there and starts again, which is kept as it is.
 */
export function sheenPlane(points: readonly Points[]): SheenPlane {
	const width = span(points, 0);
	const height = span(points, 1);
	const length = span(points, 2);
	let plane = { across: length, down: height, u: 2, v: 1 };
	if (width.size > plane.across.size) {
		plane = { across: width, down: length, u: 2, v: 0 };
	}
	if (height.size > plane.across.size) {
		plane = { across: height, down: width, u: 1, v: 0 };
	}
	const { across, down, u, v } = plane;
	return {
		from: [across.from, down.from],
		size: [across.size || 1, down.size || 1],
		u,
		v,
	};
}

/** Where each point sits in the picture, 0 to 1 from its top left corner. */
export function sheenUvs(
	points: Points,
	{ from, size, u, v }: SheenPlane
): Float32Array {
	const out = new Float32Array((points.length / 3) * 2);
	for (let i = 0; i < out.length / 2; i += 1) {
		out[i * 2] = ((points[i * 3 + u] ?? 0) - from[0]) / size[0];
		out[i * 2 + 1] = 1 - ((points[i * 3 + v] ?? 0) - from[1]) / size[1];
	}
	return out;
}
