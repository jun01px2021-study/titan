// The first two steps of a map add (titantf/titan#1489): its files are in the
// private bucket, and they are what their names say.
import { MAP_PART_BYTES, partCount } from "@hype/contracts/staff-map-adds";

import { inPieces } from "./bytes";
import { checkFile } from "./check";
import { MapAddRefused, PartsGone } from "./errors";
import { isWhole, putPart, readFile } from "./parts";
import { done, type MapAddRun, type MapAddStepRun, whileAllowed } from "./step";
import { mapAddTargets, partsBucket } from "./targets";
import { isFileOfMap } from "./workshop";

const MB = 1024 * 1024;

const inMb = (bytes: number): string =>
	`${Math.max(0.1, bytes / MB).toFixed(1)} MB`;

/** Uploaded files are there already; a Workshop map is fetched from Steam. */
export const fetchStep: MapAddStepRun = async (run) => {
	if (run.row.source === "workshop") {
		return await fetchFromSteam(run);
	}
	const missing = run.row.files.find((file) => !isWhole(file));
	if (missing) {
		throw new PartsGone(missing.name);
	}
	return done("The files are uploaded.");
};

/**
 * Steam's file goes into the private bucket in the same parts an upload has,
 * so Steam is asked once and every later step can be tried again.
 */
async function fetchFromSteam(run: MapAddRun) {
	const { _id, files, workshopId } = run.row;
	const [file] = files;
	if (!(workshopId && file)) {
		throw new MapAddRefused("This add has no Workshop item. Add it again.");
	}
	partsBucket();
	const addId = String(_id);
	const { manifestId } = await mapAddTargets().workshopItem(workshopId);
	let size = 0;
	await mapAddTargets().workshopFile(manifestId, async (item) => {
		if (!isFileOfMap(item, run.row.map)) {
			throw new MapAddRefused(
				`The map file on Steam is not ${run.row.map}.bsp: its name starts with "${item.name}". Remove this add and add the map again with the whole name of its file.`
			);
		}
		({ size } = item);
		await run.save({ "files.0.got": [], "files.0.size": size });
		const got: number[] = [];
		const pieces = inPieces(
			whileAllowed(item.bytes, run.signal),
			MAP_PART_BYTES
		);
		for await (const piece of pieces) {
			await putPart(addId, file.name, got.length, piece);
			got.push(got.length);
			// Also stops here when staff pressed Retry in the meantime.
			await run.save({ "files.0.got": got });
		}
		if (got.length !== partCount(size)) {
			throw new Error("Steam sent only a part of the file.");
		}
	});
	return done(`Got ${inMb(size)} from the Steam Workshop.`);
}

/** Every file read once, whole. */
export const checkStep: MapAddStepRun = async (run) => {
	const { _id, files } = run.row;
	const checked: string[] = [];
	for (const [at, file] of files.entries()) {
		// biome-ignore lint/performance/noAwaitInLoops: one file in memory at a time
		const sha256 = await checkFile(
			file,
			whileAllowed(readFile(String(_id), file), run.signal)
		);
		// The files of a sponsor come with the SHA-256 staff approved (#672), and
		// an upload that is tried again has the one of its first check.
		if (run.row.source === "upload" && file.sha256 && file.sha256 !== sha256) {
			throw new MapAddRefused(
				`${file.name} is not the file that was checked before. Add the map again.`
			);
		}
		await run.save({ [`files.${at}.sha256`]: sha256 });
		checked.push(`${file.name} (${inMb(file.size)})`);
	}
	return done(`${checked.slice(0, 3).join(", ")}${more(checked.length - 3)}.`);
};

const more = (count: number): string => (count > 0 ? ` and ${count} more` : "");
