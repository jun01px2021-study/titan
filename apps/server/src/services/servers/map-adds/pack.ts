// A map packed the way the game servers and players download it
// (titantf/titan#1489): `bzip2 -9`, fed and read through pipes while the parts
// go out, so neither the map nor its packed copy is ever whole in memory or on
// disk. bzip2 is in the API image (apps/server/Dockerfile).
import { spawn } from "node:child_process";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import {
	MAP_PART_BYTES,
	MAP_STORED_MAX_BYTES,
} from "@hype/contracts/staff-map-adds";

import { type Bytes, inPieces } from "./bytes";
import { MapAddRefused } from "./errors";
import { assertTool } from "./tools";

const TO_BZ2 = ["bzip2", "-9", "-c"];
const MB = 1024 * 1024;

interface PackOptions {
	command?: readonly string[];
	/** Most bytes that may come out. */
	max?: number;
	partBytes?: number;
}

/** The packed file, in parts for the bucket. */
export async function* packMap(
	file: AsyncIterable<Uint8Array>,
	{
		command = TO_BZ2,
		max = MAP_STORED_MAX_BYTES,
		partBytes = MAP_PART_BYTES,
	}: PackOptions = {}
): AsyncGenerator<Bytes> {
	const [tool = "", ...args] = command;
	assertTool(tool);
	const child = spawn(tool, args, { stdio: ["pipe", "pipe", "ignore"] });
	const ended = new Promise<Error | null>((resolve) => {
		child.once("error", (cause) =>
			resolve(new Error(`${tool} could not be started.`, { cause }))
		);
		child.once("close", (code) =>
			resolve(
				code === 0 ? null : new Error(`${tool} failed (exit ${code ?? "?"}).`)
			)
		);
	});
	// A source that breaks ends the input, and bzip2 then finishes a file that
	// is only half the map: the error counts, not the exit code.
	const fed = pipeline(Readable.from(file), child.stdin).then(
		() => null,
		(error: unknown) => error
	);
	try {
		yield* inPieces(upTo(child.stdout, max), partBytes);
		// First what went wrong with the map itself, then with the tool.
		const [ending, feeding] = await Promise.all([ended, fed]);
		const problem = isBrokenPipe(feeding)
			? (ending ?? feeding)
			: (feeding ?? ending);
		if (problem) {
			throw problem;
		}
	} catch (error) {
		throw isBrokenPipe(error) ? ((await ended) ?? error) : error;
	} finally {
		child.kill();
	}
}

/** The tool stopped reading: its own exit says why. */
const isBrokenPipe = (error: unknown): boolean =>
	["EPIPE", "ERR_STREAM_PREMATURE_CLOSE"].includes(
		String((error as { code?: unknown } | null)?.code)
	);

async function* upTo(
	chunks: AsyncIterable<Uint8Array>,
	max: number
): AsyncGenerator<Uint8Array> {
	let total = 0;
	for await (const chunk of chunks) {
		total += chunk.length;
		if (total > max) {
			throw new MapAddRefused(
				`Packed, this file is bigger than ${Math.round(max / MB)} MB, more than our servers download.`
			);
		}
		yield chunk;
	}
}
