// biome-ignore-all lint: part of the particle simulation of fx-system.js, in its style.
// biome-ignore-all format: as above.
// biome-ignore-all assist: as above.
// What moves or ends the particles of one system beside its own speed (fx-system.js): constraints after a movement
// step (a distance or a path between control points, the ground), and the operators that read control points.
import { A, A0, AGE, clamp01, D2R, DT, LIFE, LIFE0, N, PX, PY, PZ, QX, QY, QZ, R, R0, remap, ROT, RSPD, RSPD0, S1, TRAIL, TRAIL0, YAW } from "./fx-shared.js";

// keeps particle o between lo and hi away from the point c
function holdNear(d, o, c, lo, hi) {
	const x = d[o + PX] - c[0], y = d[o + PY] - c[1], z = d[o + PZ] - c[2];
	const l = Math.hypot(x, y, z) || 1e-3;
	const t = l < lo ? lo / l : l > hi ? hi / l : 1;
	if (t !== 1) {
		d[o + PX] = c[0] + x * t; d[o + PY] = c[1] + y * t; d[o + PZ] = c[2] + z * t;
	}
}

// the ground a figure stands on is the only thing here a particle can hit
function hitGround(sys, k) {
	const d = sys.data;
	const bounce = k["amount of bounce"] ?? 0, slide = Math.min(k["amount of slide"] ?? 0, 1), grow = k["radius scale"] ?? 1;
	for (let i = sys.count - 1; i >= 0; i--) {
		const o = i * N;
		const from = d[o + QZ]; // the effect stands on the ground, at 0
		if (from < -0.01) continue; // it was made under the ground
		// a particle that starts closer than its radius stays where it is, it is not pushed up
		const floor = Math.min(d[o + R] * grow, Math.max(from, 0));
		if (d[o + PZ] >= floor) continue;
		if (k["kill particle on collision"]) {
			sys.kill(i);
			continue;
		}
		const vx = d[o + PX] - d[o + QX], vy = d[o + PY] - d[o + QY], vz = d[o + PZ] - d[o + QZ];
		d[o + PZ] = floor;
		d[o + QX] = d[o + PX] - vx * slide; d[o + QY] = d[o + PY] - vy * slide; d[o + QZ] = floor + vz * bounce;
	}
}

// what the constraints of a system do after its movement step
export function constrain(sys) {
	const d = sys.data;
	for (const k of sys.def.constraints) {
		if (k.fn === "Constrain distance to control point") {
			const c = sys.cp(k["control point number"] ?? 0);
			for (let i = 0; i < sys.count; i++) holdNear(d, i * N, c, k["minimum distance"] ?? 0, k["maximum distance"] ?? 1e9);
		} else if (k.fn === "Constrain distance to path between two control points") {
			const a = sys.cp(k["start control point number"] ?? 0), b = sys.cp(k["end control point number"] ?? 0);
			const mid = k["mid point position"] ?? 0.5, travel = k["travel time"] ?? 0, hi0 = k["maximum distance"] ?? 0;
			const at = (n, other) => (n === undefined || n < 0 ? other : n);
			const hi1 = at(k["maximum distance middle"], hi0), hi2 = at(k["maximum distance end"], hi0);
			for (let i = 0; i < sys.count; i++) {
				const o = i * N;
				const t = travel > 0 ? clamp01(d[o + AGE] / travel) : 1;
				const w0 = (1 - t) * (1 - t), w1 = 2 * t * (1 - t), w2 = t * t;
				const s = w1 * mid + w2; // along the straight line; no effect here bends it
				holdNear(d, o, [a[0] + (b[0] - a[0]) * s, a[1] + (b[1] - a[1]) * s, a[2] + (b[2] - a[2]) * s], k["minimum distance"] ?? 0, w0 * hi0 + w1 * hi1 + w2 * hi2);
			}
		} else if (k.fn === "Collision via traces" && sys.effect.ground) hitGround(sys, k);
	}
}

// writes a remapped value into the game's attribute `field` of particle o; `initial` scales what it started with
export function setField(d, o, field, value, initial) {
	if (field === 1) d[o + LIFE] = Math.max(initial ? d[o + LIFE0] * value : value, 1e-3);
	else if (field === 3) d[o + R] = initial ? d[o + R0] * value : value;
	else if (field === 4) d[o + ROT] = initial ? d[o + ROT] * value : value * D2R;
	else if (field === 5) d[o + RSPD] = initial ? d[o + RSPD0] * value : value * D2R;
	else if (field === 7) d[o + A] = clamp01(initial ? d[o + A0] * value : value);
	else if (field === 10) d[o + TRAIL] = initial ? d[o + TRAIL0] * value : value;
}

const NAMES = ["First", "Second", "Third", "Fourth"];

// places control points around another one; it runs before the emitters, so what is made this step already uses them
export function setControlPoints(sys) {
	for (const op of sys.def.operators) {
		if (op.fn !== "Set Control Point Positions" || op["Set positions in world space"]) continue;
		const c = sys.cp(op["Control Point to offset positions from"] ?? 0).slice();
		for (const n of NAMES) {
			const v = sys.local(op[`${n} Control Point Location`] ?? [0, 0, 0]);
			sys.cps[op[`${n} Control Point Number`] ?? 0] = [c[0] + v[0], c[1] + v[1], c[2] + v[2]];
		}
	}
}

export const OPERATORS = {
	// particles go along with a control point that moves; what was made this step is already in its place
	"Movement Lock to Control Point"(sys, op) {
		const n = op.control_point_number ?? 0;
		const now = sys.cp(n), was = sys.before[n] ?? now;
		const x = now[0] - was[0], y = now[1] - was[1], z = now[2] - was[2];
		if (x === 0 && y === 0 && z === 0) return;
		const d = sys.data;
		const a0 = op.start_fadeout_min ?? 1, a1 = op.start_fadeout_max ?? 1, b0 = op.end_fadeout_min ?? 1, b1 = op.end_fadeout_max ?? 1;
		for (let i = 0; i < sys.count; i++) {
			const o = i * N;
			if (d[o + AGE] < DT * 1.5) continue;
			const a = a0 + d[o + S1] * (a1 - a0), b = b0 + d[o + S1] * (b1 - b0), f = d[o + AGE] / d[o + LIFE];
			const w = f <= a ? 1 : f >= b ? 0 : (b - f) / (b - a);
			d[o + PX] += x * w; d[o + PY] += y * w; d[o + PZ] += z * w;
			d[o + QX] += x * w; d[o + QY] += y * w; d[o + QZ] += z * w;
		}
	},
	"Movement Dampen Relative to Control Point"(sys, op) {
		const d = sys.data;
		const c = sys.cp(op.control_point_number ?? 0), range = op["falloff range"] ?? 0, power = op["dampen scale"] ?? 1;
		if (range <= 0) return;
		for (let i = 0; i < sys.count; i++) {
			const o = i * N;
			const l = Math.hypot(d[o + PX] - c[0], d[o + PY] - c[1], d[o + PZ] - c[2]);
			if (l >= range) continue;
			const t = (l / range) ** power;
			for (let k = 0; k < 3; k++) d[o + PX + k] = d[o + QX + k] + (d[o + PX + k] - d[o + QX + k]) * t;
		}
	},
	// what is behind the plane goes; the offset moves the plane back, against its normal
	"Cull when crossing plane"(sys, op) {
		const d = sys.data;
		const c = sys.cp(op["Control Point for point on plane"] ?? 0), n = op["Plane Normal"] ?? [0, 0, 1], back = op["Cull plane offset"] ?? 0;
		for (let i = sys.count - 1; i >= 0; i--) {
			const o = i * N;
			if ((d[o + PX] - c[0]) * n[0] + (d[o + PY] - c[1]) * n[1] + (d[o + PZ] - c[2]) * n[2] < -back) sys.kill(i);
		}
	},
	"Remap Distance to Control Point to Scalar"(sys, op) {
		const d = sys.data;
		const c = sys.cp(op["control point"] ?? 0), a = op["distance minimum"] ?? 0, b = op["distance maximum"] ?? 128;
		for (let i = 0; i < sys.count; i++) {
			const o = i * N;
			const l = Math.hypot(d[o + PX] - c[0], d[o + PY] - c[1], d[o + PZ] - c[2]);
			if (op["only active within specified distance"] && (l < Math.min(a, b) || l > Math.max(a, b))) continue;
			setField(d, o, op["output field"], remap(l, a, b, op["output minimum"] ?? 0, op["output maximum"] ?? 1), op["output is scalar of initial random range"]);
		}
	},
	"Rotation Orient Relative to CP"(sys, op) {
		const d = sys.data;
		const c = sys.cp(op["Control Point"] ?? 0), add = (op["Rotation Offset"] ?? 0) * D2R, pull = clamp01(op["Spin Strength"] ?? 1);
		for (let i = 0; i < sys.count; i++) {
			const o = i * N;
			const to = Math.atan2(d[o + PY] - c[1], d[o + PX] - c[0]) + add;
			d[o + ROT] += (to - d[o + ROT]) * pull;
		}
	},
	"Rotation Spin Yaw"(sys, op) {
		for (let i = 0; i < sys.count; i++) sys.data[i * N + YAW] += (op.yaw_rate_degrees ?? 0) * D2R * DT;
	},
};
