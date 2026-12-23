// The files of uploaded plugins (titantf/titan#1749), stored once per content:
// the key is the sha256. Nothing is deleted here, so a kept version always has
// its files.
import { createHash } from "node:crypto";

import { gridFsStorage } from "../../../lib/upload-storage";

const store = gridFsStorage("plugin_upload_files");

export const sha256Of = (bytes: Uint8Array): string =>
	createHash("sha256").update(bytes).digest("hex");

export const uploadedFile = (sha256: string) => store.get(sha256);

/** Stores files that are not there yet. Safe to run again. */
export async function keepFiles(
	files: readonly { bytes: Uint8Array; sha256: string }[]
): Promise<void> {
	for (const { bytes, sha256 } of files) {
		// biome-ignore lint/performance/noAwaitInLoops: one small file at a time keeps memory flat
		if (!(await store.get(sha256))) {
			await store.put(sha256, bytes, {
				contentType: "application/octet-stream",
			});
		}
	}
}
