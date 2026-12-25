// How the files of a new map are sent (titantf/titan#1489): cut into parts, a
// few at once, a part that fails is sent again, and a second start sends only
// what is missing. Pure: what sends a part and what waits are handed in.
import { ApiError, attemptFinished } from "@hype/contracts/http-client";
import {
	MAP_PART_BYTES,
	type MapAddUpload,
	type NewMapFile,
	partCount,
	partSize,
} from "@hype/contracts/staff-map-adds";

/** One request: the bytes `start` to `end` of a file. */
export interface UploadPart {
	end: number;
	/** The file's name as the API knows it. */
	file: string;
	key: string;
	/** Counted from 0. */
	part: number;
	size: number;
	start: number;
}

/** Parts on their way at the same time. */
const PARTS_AT_ONCE = 3;
/** How often one part is sent before the upload stops. */
export const PART_TRIES = 5;
const MAX_WAIT_MS = 15_000;

const partKey = (part: number, file: string): string => `${part}/${file}`;

/** Every part of every file, in the order they are sent. */
export function uploadParts(files: readonly NewMapFile[]): UploadPart[] {
	return files.flatMap(({ name, size }) =>
		Array.from({ length: partCount(size) }, (_, part) => {
			const start = part * MAP_PART_BYTES;
			const bytes = partSize(size, part);
			return {
				end: start + bytes,
				file: name,
				key: partKey(part, name),
				part,
				size: bytes,
				start,
			};
		})
	);
}

export interface UploadProgress {
	/** Whole percent; 100 only when every byte went out. */
	percent: number;
	sent: number;
	total: number;
}

/** How far the upload is; `sent` has the share (0 to 1) of each part. */
export function uploadProgress(
	parts: readonly UploadPart[],
	sent: ReadonlyMap<string, number>
): UploadProgress {
	let done = 0;
	let total = 0;
	for (const { key, size } of parts) {
		done += Math.round(size * Math.min(1, Math.max(0, sent.get(key) ?? 0)));
		total += size;
	}
	return {
		percent: total > 0 ? Math.floor((done / total) * 100) : 0,
		sent: done,
		total,
	};
}

/**
 * How long to wait before a part is sent again after its `tries`-th failure;
 * null when that cannot help: the API refused it, or it failed too often.
 */
export function retryDelay(
	error: unknown,
	tries: number,
	most = PART_TRIES
): number | null {
	if (tries >= most || attemptFinished(error)) {
		return null;
	}
	const asked = error instanceof ApiError ? (error.retryAfterMs ?? 0) : 0;
	return Math.max(asked, Math.min(1000 * 2 ** (tries - 1), MAX_WAIT_MS));
}

/** Waits `ms`; an abort ends the wait at once. */
export function waitFor(ms: number, signal: AbortSignal): Promise<void> {
	return new Promise((resolve, reject) => {
		const stop = () => {
			clearTimeout(timer);
			reject(signal.reason);
		};
		const timer = setTimeout(() => {
			signal.removeEventListener("abort", stop);
			resolve();
		}, ms);
		signal.addEventListener("abort", stop, { once: true });
	});
}

interface SendPartsOptions {
	atOnce?: number;
	/** A part is at the server. */
	onDone: (part: UploadPart) => void;
	/** A part failed and goes out again from its first byte. */
	onRetry?: (part: UploadPart) => void;
	parts: readonly UploadPart[];
	send: (part: UploadPart, signal: AbortSignal) => Promise<unknown>;
	signal: AbortSignal;
	/** How often one part is sent before the upload stops. */
	tries?: number;
	wait?: (ms: number, signal: AbortSignal) => Promise<void>;
}

/**
 * Sends the parts, `atOnce` at a time. The first part that cannot be sent
 * stops the others and is what this throws; an abort throws its reason.
 */
export async function sendParts({
	atOnce = PARTS_AT_ONCE,
	onDone,
	onRetry,
	parts,
	send,
	signal,
	tries: most = PART_TRIES,
	wait = waitFor,
}: SendPartsOptions): Promise<void> {
	signal.throwIfAborted();
	const halt = new AbortController();
	const stop = () => halt.abort(signal.reason);
	signal.addEventListener("abort", stop, { once: true });
	const left = [...parts];
	const failures: unknown[] = [];

	const sendOne = async (part: UploadPart, tries = 1): Promise<void> => {
		halt.signal.throwIfAborted();
		try {
			await send(part, halt.signal);
		} catch (error) {
			halt.signal.throwIfAborted();
			const delay = retryDelay(error, tries, most);
			if (delay === null) {
				throw error;
			}
			onRetry?.(part);
			await wait(delay, halt.signal);
			await sendOne(part, tries + 1);
		}
	};
	const next = async (): Promise<void> => {
		const part = left.shift();
		if (part) {
			await sendOne(part);
			onDone(part);
			await next();
		}
	};
	const lane = async () => {
		try {
			await next();
		} catch (error) {
			failures.push(error);
			halt.abort(error);
		}
	};

	await Promise.all(
		Array.from({ length: Math.min(atOnce, parts.length) }, lane)
	);
	signal.removeEventListener("abort", stop);
	signal.throwIfAborted();
	if (failures.length > 0) {
		throw failures[0];
	}
}

/** The files after more were dropped: a file of the same name replaces the old one. */
export function mergeFiles<T extends { name: string }>(
	old: readonly T[],
	added: readonly T[]
): T[] {
	const byName = new Map(old.map((file) => [fileKey(file.name), file]));
	for (const file of added) {
		byName.set(fileKey(file.name), file);
	}
	return [...byName.values()];
}

/** A file's name as `planMapFiles` gives it back. */
export const fileKey = (name: string): string => name.trim().toLowerCase();

/** The keys of the parts an upload has at the server. */
export const partsThere = ({ parts }: MapAddUpload): Set<string> =>
	new Set(parts.flatMap(({ file, got }) => got.map((n) => partKey(n, file))));

/** The files of an upload that are not completely at the server. */
export function unsentFiles(
	files: readonly NewMapFile[],
	upload: MapAddUpload
): NewMapFile[] {
	const there = partsThere(upload);
	return files.filter((file) =>
		uploadParts([file]).some(({ key }) => !there.has(key))
	);
}

/** Why the chosen files cannot finish an upload; "" when they can. */
export function resumeProblem(
	unsent: readonly NewMapFile[],
	chosen: readonly NewMapFile[]
): string {
	const sizes = new Map(chosen.map(({ name, size }) => [fileKey(name), size]));
	const missing = unsent.filter(({ name }) => !sizes.has(name));
	if (missing.length > 0) {
		return `Choose ${missing.map(({ name }) => name).join(", ")} too, all at once.`;
	}
	const other = unsent.find(({ name, size }) => sizes.get(name) !== size);
	return other
		? `This ${other.name} has another size than the one you began to send. Choose that one, or give this upload up and add the map again.`
		: "";
}
