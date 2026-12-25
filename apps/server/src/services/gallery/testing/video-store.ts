// The two buckets of ../videos-storage.ts in memory, over the same objects as
// the screenshots of ./kit.ts. Test-only.
import { randomUUID } from "node:crypto";

import type { VideoStore } from "../videos-storage";

type Objects = Map<string, Uint8Array>;

/** Unfinished uploads by id, each with its parts by number. */
export const openUploads = new Map<string, Objects>();

const tagOf = (part: number) => `"part-${part}"`;

export function memoryVideos(
	pending: Objects,
	media: Objects,
	failures: { media: boolean; pending: boolean }
): VideoStore {
	const settled = async <T>(
		bucket: keyof typeof failures,
		run: () => T
	): Promise<T> => {
		await Promise.resolve();
		if (failures[bucket]) {
			throw new Error("bucket unavailable");
		}
		return run();
	};
	return {
		abort: (_key, uploadId) =>
			settled("pending", () => {
				openUploads.delete(uploadId);
			}),
		join: (key, uploadId, tags) =>
			settled("pending", () => {
				const parts = openUploads.get(uploadId);
				if (!parts) {
					throw new Error("no such upload");
				}
				const bytes = tags.map((tag, at) => {
					const part = parts.get(String(at + 1));
					if (!part || tag !== tagOf(at + 1)) {
						throw new Error("not a part of it");
					}
					return part;
				});
				pending.set(key, new Uint8Array(Buffer.concat(bytes)));
				openUploads.delete(uploadId);
			}),
		publish: (key, to) =>
			settled("media", () => {
				const bytes = pending.get(key);
				if (!bytes) {
					throw new Error("nothing to copy");
				}
				media.set(to, bytes);
			}),
		putPart: (_key, uploadId, part, bytes) =>
			settled("pending", () => {
				const parts = openUploads.get(uploadId);
				parts?.set(String(part), new Uint8Array(bytes));
				return parts ? tagOf(part) : null;
			}),
		read: (key, start, end) =>
			settled("pending", () => {
				const bytes = pending.get(key);
				return bytes ? new Uint8Array(bytes.slice(start, end + 1)) : null;
			}),
		remove: (key) =>
			settled("pending", () => {
				pending.delete(key);
			}),
		removePublic: (key) =>
			settled("media", () => {
				media.delete(key);
			}),
		size: (key) => settled("pending", () => pending.get(key)?.length ?? null),
		start: () =>
			settled("pending", () => {
				const id = randomUUID();
				openUploads.set(id, new Map());
				return id;
			}),
	};
}
