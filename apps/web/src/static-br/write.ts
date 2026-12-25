#!/usr/bin/env bun
/**
 * Writes a Brotli copy beside every script and stylesheet of a build, for
 * serve.ts to send (#1459). Run by apps/web/Dockerfile after `next build`:
 *
 *   bun src/static-br/write.ts .next/static
 */
import { readdirSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";
import { brotliCompress, constants } from "node:zlib";

const PACKED = /\.(?:css|js)$/;
/** Under this a copy saves nothing worth a file. */
const SMALLEST = 1024;
const pack = promisify(brotliCompress);

async function copy(path: string): Promise<[before: number, after: number]> {
	const plain = await readFile(path);
	if (plain.length < SMALLEST) {
		return [0, 0];
	}
	const packed = await pack(plain, {
		params: {
			[constants.BROTLI_PARAM_MODE]: constants.BROTLI_MODE_TEXT,
			[constants.BROTLI_PARAM_QUALITY]: constants.BROTLI_MAX_QUALITY,
			[constants.BROTLI_PARAM_SIZE_HINT]: plain.length,
		},
	});
	await writeFile(`${path}.br`, packed);
	return [plain.length, packed.length];
}

const [, , folder] = process.argv;
if (!folder) {
	throw new Error("usage: bun src/static-br/write.ts <.next/static>");
}
const started = performance.now();
const files = (readdirSync(folder, { recursive: true }) as string[]).filter(
	(file) => PACKED.test(file)
);
const sizes = await Promise.all(files.map((file) => copy(join(folder, file))));
const total = (side: 0 | 1) =>
	Math.round(sizes.reduce((sum, size) => sum + size[side], 0) / 1024);
console.log(
	`${sizes.filter(([before]) => before > 0).length} Brotli copies: ${total(0)} KB in ${total(1)} KB, ${Math.round((performance.now() - started) / 1000)} s`
);
