// What the `workshop-publish` job (#679) needs from outside, in memory: the
// buckets, a small sound and an encoder. For its route tests.
import { createHash } from "node:crypto";

import { encodeWavPcm16, sineWave } from "@hype/contracts/wav";

import type { CreateOnlyBucket } from "../lib/create-only-bucket";

export const WAV = encodeWavPcm16(sineWave(1, 44_100, 440), 44_100);
export const sha256 = (bytes: Uint8Array) =>
	createHash("sha256").update(bytes).digest("hex");

/** Not a real MP3: a frame header, then the WAV's hash. */
export const encode = (wav: Uint8Array) =>
	Promise.resolve(
		new Uint8Array([0xff, 0xfb, ...Buffer.from(sha256(wav), "hex")])
	);

export type Stored = Map<string, { owner: string; sha256: string }>;

export const memoryBucket = (objects: Stored): CreateOnlyBucket => ({
	putNew(key, _bytes, meta) {
		const there = objects.get(key);
		if (!there) {
			objects.set(key, { owner: meta.owner, sha256: meta.sha256 });
			return Promise.resolve("created");
		}
		if (there.sha256 !== meta.sha256) {
			return Promise.resolve("taken");
		}
		return Promise.resolve(there.owner === meta.owner ? "own" : "same");
	},
	removeOwn(key, owner) {
		return Promise.resolve(
			objects.get(key)?.owner === owner && objects.delete(key)
		);
	},
});

/** Every step of an item that is out. */
export const ALL_DONE = {
	check: "done",
	fastdl: "done",
	launcher: "done",
	servers: "done",
	shop: "done",
} as const;
