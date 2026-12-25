// Is this an mp4 with a picture in it? Read from the file's own bytes, never
// from its name or type: an mp4 is a row of boxes (length, four letters,
// content). The first one, `ftyp`, says what kind of file it is; `moov` holds
// its tracks, and one of them has to be a video track (handler `vide`). Only
// the box headers are read, so a file of 1 GB costs a few small reads.

/** Bytes of the file from `start` on, at most `length` of them. */
export type ReadAt = (start: number, length: number) => Promise<Uint8Array>;

export interface Mp4Info {
	/** Null when the file does not say it. */
	seconds: number | null;
}

interface Box {
	/** Where its content starts and ends. */
	from: number;
	/** Where the next box starts. */
	to: number;
	type: string;
}

/** One read covers many small boxes. */
const WINDOW_BYTES = 64 * 1024;
/** A normal file has a handful of boxes a level; more is not one of ours. */
const MAX_BOXES = 64;
const HEADER_BYTES = 8;
const LONG_HEADER_BYTES = 16;
/** Kinds of file (`ftyp` brands) that make a QuickTime file an mp4 as well. */
const MP4_BRANDS = /^(?:avc1|iso.|mp4.)$/u;

type Take = (start: number, length: number) => Promise<DataView | null>;

/** Exactly `length` bytes, read through a window; null past the end. */
function windowed(read: ReadAt, size: number): Take {
	let at = 0;
	let held: Uint8Array = new Uint8Array();
	return async (start, length) => {
		if (start + length > size) {
			return null;
		}
		if (start < at || start + length > at + held.length) {
			held = await read(
				start,
				Math.min(Math.max(length, WINDOW_BYTES), size - start)
			);
			at = start;
		}
		return held.length < start - at + length
			? null
			: new DataView(held.buffer, held.byteOffset + start - at, length);
	};
}

const letters = (view: DataView, at: number): string =>
	String.fromCharCode(...[0, 1, 2, 3].map((i) => view.getUint8(at + i)));

async function boxAt(
	take: Take,
	start: number,
	end: number
): Promise<Box | null> {
	const head = await take(start, HEADER_BYTES);
	if (!head) {
		return null;
	}
	const type = letters(head, 4);
	const short = head.getUint32(0);
	let header = HEADER_BYTES;
	let length = short;
	if (short === 1) {
		const long = await take(start, LONG_HEADER_BYTES);
		if (!long) {
			return null;
		}
		header = LONG_HEADER_BYTES;
		length = Number(long.getBigUint64(HEADER_BYTES));
	} else if (short === 0) {
		length = end - start;
	}
	const to = start + length;
	return length < header || to > end
		? null
		: { from: start + header, to, type };
}

/** The boxes between `from` and `to`, up to `last` when that comes. */
async function boxesIn(
	take: Take,
	{ from, to }: Pick<Box, "from" | "to">,
	last?: string
): Promise<Box[]> {
	const boxes: Box[] = [];
	for (let at = from; at < to && boxes.length < MAX_BOXES; ) {
		// biome-ignore lint/performance/noAwaitInLoops: each box says where the next one is
		const box = await boxAt(take, at, to);
		if (!box) {
			break;
		}
		boxes.push(box);
		if (box.type === last) {
			break;
		}
		at = box.to;
	}
	return boxes;
}

const find = async (take: Take, inside: Box, type: string) =>
	(await boxesIn(take, inside, type)).find((box) => box.type === type) ?? null;

/** What the `ftyp` box says the file is: a plain QuickTime file is no mp4. */
async function isMp4Kind(take: Take, { from, to }: Box): Promise<boolean> {
	const view = await take(from, Math.min(to - from, 256));
	if (!view || view.byteLength < 4) {
		return false;
	}
	const brands = [letters(view, 0)];
	// After the first brand and its version: the others it goes by.
	for (let at = 8; at + 4 <= view.byteLength; at += 4) {
		brands.push(letters(view, at));
	}
	return brands[0] !== "qt  " || brands.some((brand) => MP4_BRANDS.test(brand));
}

async function isVideoTrack(take: Take, track: Box): Promise<boolean> {
	const media = await find(take, track, "mdia");
	const handler = media ? await find(take, media, "hdlr") : null;
	// Version and flags, a reserved word, then the kind of track.
	const view = handler ? await take(handler.from, 12) : null;
	return view !== null && letters(view, 8) === "vide";
}

async function secondsOf(take: Take, movie: Box): Promise<number | null> {
	const header = await find(take, movie, "mvhd");
	const long = header ? await take(header.from, 32) : null;
	if (!long) {
		return null;
	}
	const wide = long.getUint8(0) === 1;
	const scale = long.getUint32(wide ? 20 : 12);
	const length = wide ? Number(long.getBigUint64(24)) : long.getUint32(16);
	const seconds = scale > 0 ? Math.round(length / scale) : 0;
	return seconds > 0 && Number.isSafeInteger(seconds) ? seconds : null;
}

/** Whether a file can still be an mp4, from its first bytes. */
export const startsLikeMp4 = (bytes: Uint8Array): boolean =>
	bytes.length >= HEADER_BYTES &&
	String.fromCharCode(...bytes.subarray(4, 8)) === "ftyp";

/** What the mp4 says of itself; null when it is not one, or has no video. */
export async function readMp4(
	read: ReadAt,
	size: number
): Promise<Mp4Info | null> {
	const take = windowed(read, size);
	const boxes = await boxesIn(take, { from: 0, to: size }, "moov");
	const [first] = boxes;
	const movie = boxes.find((box) => box.type === "moov");
	if (!(first?.type === "ftyp" && movie && (await isMp4Kind(take, first)))) {
		return null;
	}
	const tracks = (await boxesIn(take, movie)).filter(
		(box) => box.type === "trak"
	);
	for (const track of tracks) {
		// biome-ignore lint/performance/noAwaitInLoops: the first video track ends it
		if (await isVideoTrack(take, track)) {
			return { seconds: await secondsOf(take, movie) };
		}
	}
	return null;
}
