// Stand-ins for what a map add talks to (./targets), all in memory: FastDL,
// the private bucket and Steam. For ./run.test and the route suite
// (routes/servers/admin/map-adds.test).
import { createHash } from "node:crypto";

import type { MultipartBucket } from "../../../lib/multipart-bucket";
import { inPieces } from "./bytes";
import type { MapAddTargets } from "./targets";
import type { SteamName } from "./workshop";

const PIECE = 8 * 1024 * 1024;
const HEADER = 1036;
/** Steam cuts longer names of files. */
const STEAM_NAME_MAX = 15;

/** The smallest file that passes as a TF2 map; `mark` makes it another one. */
export function fakeBsp(mark = 0, size = 2048): Uint8Array<ArrayBuffer> {
	const bytes = new Uint8Array(size);
	bytes.set(new TextEncoder().encode("VBSP"));
	new DataView(bytes.buffer).setInt32(4, 20, true);
	bytes[Math.min(HEADER + 1, size - 1)] = mark;
	return bytes;
}

/** What Steam says the file of `map` is called. */
export function steamName(map: string): SteamName {
	const file = `${map}.bsp`;
	return {
		name: file.slice(0, STEAM_NAME_MAX),
		nameSha1: createHash("sha1").update(file).digest("hex"),
	};
}

export async function* streamOf(...chunks: Uint8Array[]) {
	for (const chunk of chunks) {
		// biome-ignore lint/performance/noAwaitInLoops: a stream has gaps
		await Promise.resolve();
		yield chunk;
	}
}

export function fakeTargets() {
	/** What is on FastDL: name to the SHA-256 it says it was made from. */
	const fastdl = new Map<string, string>();
	const parts = new Map<string, Uint8Array<ArrayBuffer>>();
	/** Every name something was written to or taken from, in order. */
	const calls: string[] = [];
	const bucket: MultipartBucket = {
		copyToFree(from, to) {
			calls.push(`copy ${to}`);
			const sha256 = fastdl.get(from);
			if (sha256 === undefined) {
				return Promise.reject(new Error("the copy answered 404"));
			}
			const free = !fastdl.has(to);
			if (free) {
				fastdl.set(to, sha256);
			}
			return Promise.resolve(free);
		},
		find(key) {
			const sha256 = fastdl.get(key);
			return Promise.resolve(sha256 === undefined ? null : { sha256 });
		},
		async putParts(key, pieces, { sha256 }) {
			for await (const piece of pieces) {
				calls.push(`put ${key} ${piece.length}`);
			}
			fastdl.set(key, sha256);
		},
		remove(key) {
			fastdl.delete(key);
			return Promise.resolve();
		},
	};
	const targets: MapAddTargets = {
		fastdl: () => bucket,
		pack: (file) => inPieces(file, PIECE),
		parts: () => ({
			delete(key) {
				parts.delete(key);
				return Promise.resolve();
			},
			get: (key) => Promise.resolve(parts.get(key) ?? null),
			put(key, bytes) {
				parts.set(key, bytes.slice());
				return Promise.resolve();
			},
		}),
		workshopFile: (_manifestId, use) => {
			const file = fakeBsp();
			return use({
				bytes: streamOf(file.subarray(0, 700), file.subarray(700)),
				...steamName("koth_newmap_b1"),
				size: file.length,
			});
		},
		workshopFileName: () => Promise.resolve(steamName("koth_newmap_b1")),
		workshopItem: (id) =>
			Promise.resolve({
				id,
				manifestId: "77",
				map: "koth_newmap_b1",
				pictureUrl: "",
				size: 2048,
				title: "New map",
			}),
	};
	return { bucket, calls, fastdl, parts, targets };
}
