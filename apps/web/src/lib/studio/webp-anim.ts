// An animated WebP from stills the browser wrote. A canvas can only save one
// picture, so each frame is saved as a WebP and its picture data goes, as it
// is, into the frames of an animation (the RIFF container of the format's
// specification). The server's reader (services/media) takes the same chunks.

/** Chunks of a still that are its picture; the rest is about the file. */
const PICTURE_CHUNKS = new Set(["ALPH", "VP8 ", "VP8L"]);
const HEADER = 12;
const CHUNK_HEADER = 8;
/** VP8X flags. */
const ANIMATED = 0x02;
const SEE_THROUGH = 0x10;
/** ANMF flag: the frame replaces what was there, see-through parts too. */
const REPLACE = 0x02;

export interface WebpFrame {
	/** A whole still WebP file. */
	bytes: Uint8Array;
	ms: number;
}

const ascii = (bytes: Uint8Array, from: number, to: number) =>
	String.fromCharCode(...bytes.subarray(from, to));

const letters = (text: string) => [...text].map((c) => c.charCodeAt(0));

function little(value: number, bytes: number): number[] {
	return Array.from(
		{ length: bytes },
		(_, i) => Math.floor(value / 256 ** i) % 256
	);
}

const readLittle = (bytes: Uint8Array, at: number): number =>
	(bytes[at] ?? 0) +
	(bytes[at + 1] ?? 0) * 2 ** 8 +
	(bytes[at + 2] ?? 0) * 2 ** 16 +
	(bytes[at + 3] ?? 0) * 2 ** 24;

const joined = (parts: readonly ArrayLike<number>[]) => {
	const size = parts.reduce((sum, part) => sum + part.length, 0);
	const out = new Uint8Array(size);
	let at = 0;
	for (const part of parts) {
		out.set(part, at);
		at += part.length;
	}
	return out;
};

/** A chunk with its length, padded to an even size as RIFF asks. */
const chunk = (name: string, data: ArrayLike<number>) =>
	joined([
		letters(name),
		little(data.length, 4),
		data,
		data.length % 2 === 1 ? [0] : [],
	]);

/** The picture chunks of a still WebP, headers and padding included. */
export function pictureChunks(still: Uint8Array): {
	data: Uint8Array;
	seeThrough: boolean;
} {
	if (ascii(still, 0, 4) !== "RIFF" || ascii(still, 8, 12) !== "WEBP") {
		throw new Error("not-webp");
	}
	const kept: Uint8Array[] = [];
	let seeThrough = false;
	let at = HEADER;
	while (at + CHUNK_HEADER <= still.length) {
		const name = ascii(still, at, at + 4);
		const length = readLittle(still, at + 4);
		const end = at + CHUNK_HEADER + length + (length % 2);
		if (PICTURE_CHUNKS.has(name)) {
			kept.push(still.subarray(at, end));
			// Lossless data carries its own see-through parts.
			seeThrough ||= name !== "VP8 ";
		}
		at = end;
	}
	if (kept.length === 0) {
		throw new Error("no-picture");
	}
	return { data: joined(kept), seeThrough };
}

/** The frames as one animation that loops forever, all of this size. */
export function animatedWebp(
	frames: readonly WebpFrame[],
	width: number,
	height: number
): Uint8Array<ArrayBuffer> {
	const pictures = frames.map(({ bytes, ms }) => ({
		...pictureChunks(bytes),
		ms,
	}));
	if (pictures.length === 0) {
		throw new Error("no-frames");
	}
	const seeThrough = pictures.some((picture) => picture.seeThrough);
	const size = [...little(width - 1, 3), ...little(height - 1, 3)];
	const body = joined([
		letters("WEBP"),
		chunk("VP8X", [
			ANIMATED + (seeThrough ? SEE_THROUGH : 0),
			0,
			0,
			0,
			...size,
		]),
		// No background colour, and 0 loops: forever.
		chunk("ANIM", [0, 0, 0, 0, 0, 0]),
		...pictures.map(({ data, ms }) =>
			chunk(
				"ANMF",
				joined([
					// At the top left corner, the whole size.
					[0, 0, 0, 0, 0, 0],
					size,
					little(Math.max(1, Math.round(ms)), 3),
					[REPLACE],
					data,
				])
			)
		),
	]);
	return joined([letters("RIFF"), little(body.length, 4), body]);
}
