// A stream of bytes in pieces of one size (titantf/titan#1489): the private
// bucket and the download storage both take a file in equal parts, and only
// one part is ever in memory.
export type Bytes = Uint8Array<ArrayBuffer>;

/** `chunks` again, every piece `size` bytes long but the last. */
export async function* inPieces(
	chunks: AsyncIterable<Uint8Array>,
	size: number
): AsyncGenerator<Bytes> {
	let piece: Bytes = new Uint8Array(size);
	let filled = 0;
	for await (const chunk of chunks) {
		let from = 0;
		while (from < chunk.length) {
			const some = chunk.subarray(from, from + size - filled);
			piece.set(some, filled);
			filled += some.length;
			from += some.length;
			if (filled === size) {
				yield piece;
				piece = new Uint8Array(size);
				filled = 0;
			}
		}
	}
	if (filled > 0) {
		yield piece.slice(0, filled);
	}
}
