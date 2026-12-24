// What is really in a file of a new map (titantf/titan#1489). The name says
// what it should be; the bytes say what it is. Read once from front to end:
// only its first kilobyte (a mission: all of it) stays in memory. A .bsp and a
// .nav get the same checks as in game/server/mapfetch.py, so a server never
// throws away what we took.
import { createHash } from "node:crypto";
import type { MapAddFile, MapFileKind } from "@hype/contracts/staff-map-adds";

import { MapAddRefused } from "./errors";
import { countWaves } from "./mission";

const LUMPS = 64;
const LUMP_BYTES = 16;
const LUMPS_AT = 8;
const HEADER_BYTES = LUMPS_AT + LUMPS * LUMP_BYTES;
/** Team Fortress 2 maps; 19 is older games, 21 newer ones. */
const TF2_BSP = 20;
const NAV_MAGIC = 0xfe_ed_fa_ce;
const NAV_MAX_VERSION = 32;
const PLAIN_RE = /^[\t\n\r -~]*$/u;

const viewOf = (bytes: Uint8Array) =>
	new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

/** Why this is not a map TF2 can load; `size` is that of the whole file. */
export function bspProblem(head: Uint8Array, size: number): string | null {
	if (new TextDecoder("latin1").decode(head.subarray(0, 4)) !== "VBSP") {
		return "is not a map file (a .bsp starts with VBSP)";
	}
	if (head.length < HEADER_BYTES) {
		return "is cut off: a part of its header is missing";
	}
	const view = viewOf(head);
	const version = view.getInt32(4, true);
	if (version !== TF2_BSP) {
		return `is made for another game: its map version is ${version}, Team Fortress 2 has ${TF2_BSP}`;
	}
	for (let lump = 0; lump < LUMPS; lump += 1) {
		const at = LUMPS_AT + lump * LUMP_BYTES;
		const start = view.getInt32(at, true);
		const length = view.getInt32(at + 4, true);
		if (start < 0 || length < 0 || (length > 0 && start + length > size)) {
			return "is cut off or damaged: its list of contents points past the end";
		}
	}
	return null;
}

/** Why this is not a navigation mesh. */
export function navProblem(head: Uint8Array): string | null {
	const view = viewOf(head);
	if (head.length < 8 || view.getUint32(0, true) !== NAV_MAGIC) {
		return "is not a navigation mesh";
	}
	const version = view.getUint32(4, true);
	return version >= 1 && version <= NAV_MAX_VERSION
		? null
		: `has a version no server knows (${version})`;
}

/** Why this is not a mission. */
export function popProblem(text: string): string | null {
	if (!PLAIN_RE.test(text)) {
		return "is not plain text: take out accents, emoji and other special characters";
	}
	return countWaves(text) > 0
		? null
		: "has no waves, so it is not a mission file";
}

/** The text of a mission; the decoder drops the mark some editors put in front. */
export const missionText = (bytes: Uint8Array): string =>
	new TextDecoder().decode(bytes);

const KEEP: Record<MapFileKind, number> = {
	bsp: HEADER_BYTES,
	nav: 16,
	pop: Number.POSITIVE_INFINITY,
};

const problemOf = (
	kind: MapFileKind,
	head: Uint8Array,
	size: number
): string | null => {
	if (kind === "bsp") {
		return bspProblem(head, size);
	}
	return kind === "nav" ? navProblem(head) : popProblem(missionText(head));
};

/** Reads the whole file. Its SHA-256, or a `MapAddRefused` in words for staff. */
export async function checkFile(
	{ kind, name, size }: MapAddFile,
	bytes: AsyncIterable<Uint8Array>
): Promise<string> {
	const hash = createHash("sha256");
	const front: Uint8Array[] = [];
	let kept = 0;
	let total = 0;
	for await (const chunk of bytes) {
		hash.update(chunk);
		total += chunk.length;
		if (kept < KEEP[kind]) {
			const some = chunk.slice(0, KEEP[kind] - kept);
			front.push(some);
			kept += some.length;
		}
	}
	if (total !== size) {
		throw new MapAddRefused(
			`${name} has ${total} bytes instead of ${size}. Add the map again.`
		);
	}
	const problem = problemOf(kind, Buffer.concat(front), size);
	if (problem) {
		throw new MapAddRefused(`${name} ${problem}.`);
	}
	return hash.digest("hex");
}
