// The parts of an add's files in the private bucket (titantf/titan#1489): from
// the browser of staff, or from Steam. Each part is an object of its own, so
// one that is sent again replaces itself. The bucket deletes them after a week.
import { partCount, partSize } from "@hype/contracts/staff-map-adds";
import type { MapAddRow } from "@hype/db";

import { PartsGone } from "./errors";
import { partsBucket } from "./targets";
import { inOrder } from "./workshop-files";

/** Parts (8 MB each) read at once, and parts deleted at once. */
const READ_AT_ONCE = 2;
const DELETE_AT_ONCE = 8;

type RowFile = Pick<MapAddRow["files"][number], "name" | "size">;

export const partKey = (addId: string, file: string, part: number): string =>
	`map-adds/${addId}/${file}/${part}`;

export const partNumbers = (size: number): number[] =>
	Array.from({ length: partCount(size) }, (_, part) => part);

/** Whether every part of the file is there. */
export const isWhole = (file: { got: number[]; size: number }): boolean =>
	file.size > 0 && new Set(file.got).size >= partCount(file.size);

export async function putPart(
	addId: string,
	file: string,
	part: number,
	bytes: Uint8Array
): Promise<void> {
	await partsBucket().put(partKey(addId, file, part), bytes, {
		contentType: "application/octet-stream",
	});
}

/** The file from front to end. Throws `PartsGone` when a part is not there. */
export async function* readFile(
	addId: string,
	{ name, size }: RowFile
): AsyncGenerator<Uint8Array> {
	const storage = partsBucket();
	yield* inOrder(partNumbers(size), READ_AT_ONCE, async (part) => {
		const bytes = await storage.get(partKey(addId, name, part));
		if (bytes?.length !== partSize(size, part)) {
			throw new PartsGone(name);
		}
		return bytes;
	});
}

/** The files are where they belong: their parts can go. */
export async function removeParts(
	addId: string,
	files: readonly RowFile[]
): Promise<void> {
	const storage = partsBucket();
	const keys = files.flatMap(({ name, size }) =>
		partNumbers(size).map((part) => partKey(addId, name, part))
	);
	for (let at = 0; at < keys.length; at += DELETE_AT_ONCE) {
		// biome-ignore lint/performance/noAwaitInLoops: a few at a time
		await Promise.all(
			keys.slice(at, at + DELETE_AT_ONCE).map((key) => storage.delete(key))
		);
	}
}
