// A tiny mp4 for tests: the boxes the server reads (../videos-mp4.ts), then
// random filling up to the size asked for, so no two are the same file.
import { randomBytes } from "node:crypto";

const text = (value: string) => new TextEncoder().encode(value);

function join(...pieces: Uint8Array[]): Uint8Array<ArrayBuffer> {
	const whole = new Uint8Array(
		pieces.reduce((sum, piece) => sum + piece.length, 0)
	);
	let at = 0;
	for (const piece of pieces) {
		whole.set(piece, at);
		at += piece.length;
	}
	return whole;
}

/** `length` zero bytes with some numbers of four bytes in them, by place. */
function numbers(length: number, values: Record<number, number>): Uint8Array {
	const view = new DataView(new ArrayBuffer(length));
	for (const [at, value] of Object.entries(values)) {
		view.setUint32(Number(at), value);
	}
	return new Uint8Array(view.buffer);
}

/** A box: its length, its four letters, its content. */
export function box(
	type: string,
	...content: Uint8Array[]
): Uint8Array<ArrayBuffer> {
	const inside = join(...content);
	return join(numbers(4, { 0: inside.length + 8 }), text(type), inside);
}

export interface Mp4Options {
	brand?: string;
	/** "soun" makes a file with sound only. */
	handler?: string;
	/** `moov` after the pictures, as most recorders write it. */
	moovLast?: boolean;
	seconds?: number;
	size?: number;
}

export function mp4({
	brand = "isom",
	handler = "vide",
	moovLast = false,
	seconds = 65,
	size = 2000,
}: Mp4Options = {}): Uint8Array<ArrayBuffer> {
	const kind = box("ftyp", text(brand), numbers(4, {}), text(brand));
	const movie = box(
		"moov",
		box("mvhd", numbers(100, { 12: 1000, 16: seconds * 1000 })),
		box(
			"trak",
			box("mdia", box("hdlr", numbers(8, {}), text(handler), numbers(12, {})))
		)
	);
	// Random at its start is enough to tell two apart.
	const filling = new Uint8Array(size - kind.length - movie.length - 8);
	filling.set(randomBytes(Math.min(32, filling.length)));
	const pictures = box("mdat", filling);
	return moovLast ? join(kind, pictures, movie) : join(kind, movie, pictures);
}
