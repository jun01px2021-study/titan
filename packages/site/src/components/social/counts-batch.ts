/*
 * One small request for the counts of everything that comes on screen at the
 * same time (use-live-counts.ts). React-free (bun-tested in
 * counts-batch.test.ts).
 */
import type { LiveCounts } from "./known-counts";

interface Batch {
	answer: Promise<Map<string, LiveCounts>>;
	ids: Set<string>;
}

/**
 * Asks for one id at a time; the ids asked for within `waitMs` go out as one
 * `read`, with `max` ids at most. An id the server leaves out is null.
 */
export function batchedCounts(
	read: (ids: string[]) => Promise<LiveCounts[]>,
	{ max, waitMs }: { max: number; waitMs: number }
): (id: string) => Promise<LiveCounts | null> {
	let open: Batch | null = null;

	async function readBatch(ids: Set<string>) {
		await new Promise((done) => {
			setTimeout(done, waitMs);
		});
		if (open?.ids === ids) {
			open = null;
		}
		const items = await read([...ids]);
		return new Map(items.map((item) => [item.id, item]));
	}

	return async (id) => {
		if (!open || open.ids.size >= max) {
			const ids = new Set<string>();
			open = { answer: readBatch(ids), ids };
		}
		open.ids.add(id);
		const answer = await open.answer;
		return answer.get(id) ?? null;
	};
}
