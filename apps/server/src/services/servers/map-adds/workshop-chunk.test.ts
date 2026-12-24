import { describe, expect, test } from "bun:test";
import { createCipheriv, createHash } from "node:crypto";
import { deflateRawSync } from "node:zlib";
import { which, zstdCompressSync } from "bun";

import { openChunk } from "./workshop-chunk";

const KEY = Buffer.alloc(32, 7);
const IV = Buffer.alloc(16, 9);
const PIECE = Buffer.from("Steam piece ".repeat(20));
/** PIECE as LZMA (Python's lzma, preset 1): the settings, then the data. */
const LZMA_SETTINGS = Buffer.from("XQAAEAA=", "base64");
const LZMA_DATA = Buffer.from("ACmdCKYkudyiueBSauTp0CewDf//+8cgAA==", "base64");

/** As Steam's content servers send it. */
function sealed(packed: Uint8Array): Buffer {
	const first = createCipheriv("aes-256-ecb", KEY, null);
	first.setAutoPadding(false);
	const rest = createCipheriv("aes-256-cbc", KEY, IV);
	return Buffer.concat([
		first.update(IV),
		first.final(),
		rest.update(packed),
		rest.final(),
	]);
}

const listed = (piece: Buffer) => ({
	cb_original: piece.length,
	offset: 0,
	sha: createHash("sha1").update(piece).digest("hex").toUpperCase(),
});

const open = async (packed: Uint8Array) =>
	Buffer.from(await openChunk(sealed(packed), KEY, listed(PIECE)));

function zipped(method: 0 | 8): Buffer {
	const header = Buffer.alloc(30);
	header.write("PK\u0003\u0004", "latin1");
	header.writeUInt16LE(method, 8);
	header.writeUInt16LE(1, 26);
	return Buffer.concat([
		header,
		Buffer.from("z"),
		method === 8 ? deflateRawSync(PIECE) : PIECE,
	]);
}

describe("openChunk", () => {
	test("opens a piece that is not packed", async () => {
		expect(await open(PIECE)).toEqual(PIECE);
	});

	test("opens a zip, packed or not", async () => {
		expect(await open(zipped(8))).toEqual(PIECE);
		expect(await open(zipped(0))).toEqual(PIECE);
	});

	test("opens zstd", async () => {
		const packed = Buffer.concat([
			Buffer.from("VSZa0000"),
			zstdCompressSync(PIECE),
			Buffer.alloc(15),
		]);
		expect(await open(packed)).toEqual(PIECE);
	});

	// xz is in the API image; a machine without it cannot check this one.
	test.skipIf(!which("xz"))("opens LZMA", async () => {
		const packed = Buffer.concat([
			Buffer.from("VZa0000"),
			LZMA_SETTINGS,
			LZMA_DATA,
			Buffer.alloc(10),
		]);
		expect(await open(packed)).toEqual(PIECE);
	});

	test("refuses a piece that is not the one Steam lists", async () => {
		const other = listed(Buffer.from("something else"));
		await expect(openChunk(sealed(PIECE), KEY, other)).rejects.toThrow(
			"damaged piece"
		);
	});
});
