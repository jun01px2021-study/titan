// The game file made from an uploaded sound (#679): an MP3 for the game and
// the launcher, and its bzip2 copy for FastDL. Both tools are in the API
// image (apps/server/Dockerfile) and are fed through pipes: no file is
// written, and nothing a player typed is on the command line.
import { spawn } from "bun";

type Bytes = Uint8Array<ArrayBuffer>;

const TIMEOUT_MS = 60_000;
/**
 * Mono, 44.1 kHz (the rate the game plays MP3s at), constant 128 kbit/s, no
 * tags: the same sound gives the same file.
 */
const TO_MP3 = [
	"lame",
	"--quiet",
	"--noreplaygain",
	"-m",
	"m",
	"--cbr",
	"-b",
	"128",
	"--resample",
	"44.1",
	"-t",
	"-",
	"-",
];
const TO_BZ2 = ["bzip2", "-9", "-c"];

function start(command: string[], input: Bytes) {
	try {
		return spawn(command, {
			stderr: "pipe",
			stdin: input,
			stdout: "pipe",
			timeout: TIMEOUT_MS,
		});
	} catch (cause) {
		throw new Error(`${command[0]} is not installed on the API server.`, {
			cause,
		});
	}
}

/** What a tool writes for `input`. Throws when it is missing or fails. */
export async function pipeThrough(
	command: string[],
	input: Bytes
): Promise<Bytes> {
	const child = start(command, input);
	const [out, problem, code] = await Promise.all([
		new Response(child.stdout).arrayBuffer(),
		new Response(child.stderr).text(),
		child.exited,
	]);
	if (code !== 0 || out.byteLength === 0) {
		const said = problem.trim().slice(0, 200);
		throw new Error(
			`${command[0]} could not convert the sound (exit ${code}). ${said}`
		);
	}
	return new Uint8Array(out);
}

export const encodeMp3 = (wav: Bytes): Promise<Bytes> =>
	pipeThrough(TO_MP3, wav);

export const compressBz2 = (bytes: Bytes): Promise<Bytes> =>
	pipeThrough(TO_BZ2, bytes);

/** Starts with an MPEG audio frame. */
export const isMp3 = (bytes: Uint8Array): boolean =>
	// biome-ignore lint/suspicious/noBitwiseOperators: a frame starts with 11 set bits
	bytes[0] === 0xff && ((bytes[1] ?? 0) & 0xe0) === 0xe0;
