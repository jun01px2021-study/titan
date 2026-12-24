// One piece of a Workshop file as Steam's content servers send it: encrypted
// (AES-256 with the depot's key) and packed, in one of three ways
// (titantf/titan#1489). The SHA-1 Steam lists for the piece says whether it
// came out right, whatever way it was packed.
import { createDecipheriv, createHash } from "node:crypto";
import { inflateRawSync } from "node:zlib";
import { spawn, zstdDecompress } from "bun";

import { assertTool } from "./tools";

export interface SteamChunk {
	/** Size as part of the file, and as it is sent. */
	cb_original: number;
	offset: number | string;
	/** SHA-1 of the piece of the file; also its name on the content servers. */
	sha: string;
}

const IV_BYTES = 16;
const XZ_TIMEOUT_MS = 60_000;

/** The first block is the IV, encrypted on its own. */
export function decryptChunk(data: Uint8Array, key: Uint8Array): Buffer {
	const first = createDecipheriv("aes-256-ecb", key, null);
	first.setAutoPadding(false);
	const iv = Buffer.concat([
		first.update(data.subarray(0, IV_BYTES)),
		first.final(),
	]);
	const rest = createDecipheriv("aes-256-cbc", key, iv);
	return Buffer.concat([rest.update(data.subarray(IV_BYTES)), rest.final()]);
}

/**
 * `VZa`, 4 bytes of time or CRC, 5 bytes of LZMA settings, LZMA data and a
 * footer. xz reads the older `.lzma` files: the settings, the size, the data.
 * It complains about the footer after it wrote everything, so only what came
 * out counts.
 */
async function unpackLzma(packed: Buffer, size: number): Promise<Uint8Array> {
	const length = Buffer.alloc(8);
	length.writeBigUInt64LE(BigInt(size));
	const input = Buffer.concat([
		packed.subarray(7, 12),
		length,
		packed.subarray(12),
	]);
	assertTool("xz");
	const child = spawn(["xz", "--format=lzma", "-dc"], {
		stderr: "ignore",
		stdin: new Uint8Array(input),
		stdout: "pipe",
		timeout: XZ_TIMEOUT_MS,
	});
	const [out] = await Promise.all([
		new Response(child.stdout).arrayBuffer(),
		child.exited,
	]);
	return new Uint8Array(out);
}

/** A zip with one file in it. */
function unpackZip(packed: Buffer, size: number): Uint8Array {
	const method = packed.readUInt16LE(8);
	const data = packed.subarray(
		30 + packed.readUInt16LE(26) + packed.readUInt16LE(28)
	);
	return method === 0
		? data.subarray(0, size)
		: inflateRawSync(data, { maxOutputLength: size });
}

async function unpack(packed: Buffer, size: number): Promise<Uint8Array> {
	const start4 = packed.subarray(0, 4).toString("latin1");
	if (start4 === "VSZa") {
		// 8 bytes in front, 15 at the end.
		return await zstdDecompress(packed.subarray(8, packed.length - 15));
	}
	if (start4.startsWith("VZa")) {
		return await unpackLzma(packed, size);
	}
	if (start4.startsWith("PK")) {
		return unpackZip(packed, size);
	}
	return packed;
}

/** The piece of the file. Throws when it is not the one Steam lists. */
export async function openChunk(
	data: Uint8Array,
	key: Uint8Array,
	chunk: SteamChunk
): Promise<Uint8Array> {
	const piece = await unpack(decryptChunk(data, key), chunk.cb_original);
	const sha = createHash("sha1").update(piece).digest("hex");
	if (piece.length !== chunk.cb_original || sha !== chunk.sha.toLowerCase()) {
		throw new Error("Steam sent a damaged piece of the file.");
	}
	return piece;
}
