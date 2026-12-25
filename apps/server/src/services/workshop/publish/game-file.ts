// One checked file of the game, as the publishing passes it on (#679).
import { createHash } from "node:crypto";

export interface GameFile {
	bytes: Uint8Array<ArrayBuffer>;
	/** Where it goes, relative to tf/. */
	path: string;
	sha256: string;
}

export const sha256Of = (bytes: Uint8Array): string =>
	createHash("sha256").update(bytes).digest("hex");

export const gameFile = (
	path: string,
	bytes: Uint8Array<ArrayBuffer>
): GameFile => ({ bytes, path, sha256: sha256Of(bytes) });
