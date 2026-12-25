/**
 * The Brotli copies on the web image's runtime (#1459), part of
 * `bun run test:ops:maintenance` on the staged standalone build: a script and
 * a stylesheet of a real page come as the copy written at build time, with
 * Next's caching and security headers, and unpack to the plain file.
 */
import { brotliDecompressSync } from "node:zlib";

import { base, check, get } from "./web-smoke-lib";

const FILES = /\/_next\/static\/[\w./~-]+\.(?:css|js)(?=["\\?])/g;
const KEPT = "public, max-age=31536000, immutable";

async function bytes(path: string, encoding: string) {
	const res = await fetch(`${base}${path}`, {
		// Bun: the body as it was sent.
		decompress: false,
		headers: { "Accept-Encoding": encoding },
	});
	return { body: Buffer.from(await res.arrayBuffer()), res };
}

export async function staticSmoke(): Promise<void> {
	console.log("▸ scripts and styles come as their Brotli copies");
	const html = await (await get("/terms")).text();
	const files = [...new Set(html.match(FILES))];
	for (const kind of [".css", ".js"]) {
		// The largest ones have a copy; the first few are enough to find one.
		const sent = await Promise.all(
			files
				.filter((file) => file.endsWith(kind))
				.slice(0, 12)
				.map(async (file) => ({
					file,
					packed: await bytes(file, "br"),
					plain: await bytes(file, "identity"),
				}))
		);
		const copy = sent.find(
			({ packed }) => packed.res.headers.get("content-encoding") === "br"
		);
		check(copy !== undefined, `a ${kind} file of /terms is sent as Brotli`);
		if (!copy) {
			continue;
		}
		const { headers } = copy.packed.res;
		check(
			brotliDecompressSync(copy.packed.body).equals(copy.plain.body) &&
				copy.plain.res.headers.get("content-encoding") === null,
			`${copy.file}: ${copy.plain.body.length} bytes in ${copy.packed.body.length}, the same file`
		);
		check(
			headers.get("cache-control") === KEPT &&
				headers.get("content-type") ===
					copy.plain.res.headers.get("content-type") &&
				headers.get("x-content-type-options") === "nosniff" &&
				(headers.get("vary") ?? "").includes("Accept-Encoding"),
			`${copy.file}: caching, type and security headers as before`
		);
	}
}
