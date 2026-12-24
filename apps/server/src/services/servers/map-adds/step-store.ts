// The map on FastDL (titantf/titan#1489), where game servers
// (game/server/mapfetch.py) and players get it: `tf/maps/<name>.bsp.bz2` and
// next to it `<name>.nav.bz2`. Nothing there is ever replaced. A file is packed
// on its way to a name of its own first and gets its real name once it is
// whole and only while that name is free. The bucket deletes what is left under
// `staging/map-adds/` after a day; every try packs the file again, so nothing
// here counts on an older one.
import type { MapAddRow } from "@hype/db";

import type { MultipartBucket } from "../../../lib/multipart-bucket";
import { fastdlKey } from "../../workshop/publish/targets";
import { MapAddRefused } from "./errors";
import { nameInUse, reservedName } from "./names";
import { readFile } from "./parts";
import { done, type MapAddRun, type MapAddStepRun, whileAllowed } from "./step";
import { fastdlBucket, mapAddTargets } from "./targets";

type RowFile = MapAddRow["files"][number];

const keyOf = (file: RowFile): string => fastdlKey(`maps/${file.name}`);
const stagingKey = (addId: string, file: RowFile): string =>
	`staging/map-adds/${addId}/${file.name}.bz2`;

/** True when this very file is there. Refuses another one under its name. */
async function isThere(
	bucket: MultipartBucket,
	file: RowFile
): Promise<boolean> {
	const found = await bucket.find(keyOf(file));
	if (!found) {
		return false;
	}
	if (found.sha256 === file.sha256) {
		return true;
	}
	const way =
		file.kind === "nav"
			? "Add the map without the .nav, or give both files another name."
			: "Give this map another name, such as one with a new version at the end.";
	throw new MapAddRefused(
		`FastDL already has ${found.sha256 ? "another" : "a"} ${file.name}${found.sha256 ? "" : ", and we cannot tell whether it is the same file"}. ${way}`
	);
}

async function publish(
	run: MapAddRun,
	bucket: MultipartBucket,
	file: RowFile
): Promise<void> {
	const addId = String(run.row._id);
	const staging = stagingKey(addId, file);
	const bytes = whileAllowed(readFile(addId, file), run.signal);
	try {
		await bucket.putParts(staging, mapAddTargets().pack(bytes), {
			contentType: "application/x-bzip2",
			owner: `map-add-${addId}`,
			sha256: file.sha256,
		});
		await run.mayGoOn();
		// Taken in the meantime is fine when it is the same file.
		const copied = await bucket.copyToFree(staging, keyOf(file));
		if (!(copied || (await isThere(bucket, file)))) {
			throw new Error(`FastDL did not take ${file.name}. Try again.`);
		}
	} finally {
		await bucket.remove(staging).catch(() => null);
	}
}

export const storeStep: MapAddStepRun = async (run) => {
	const { files, map } = run.row;
	const bucket = fastdlBucket();
	const reserved = reservedName(map);
	if (reserved) {
		throw new MapAddRefused(reserved);
	}
	// All names first: a map must not be there without its navigation mesh.
	const missing: RowFile[] = [];
	for (const file of files.filter(({ kind }) => kind !== "pop")) {
		// biome-ignore lint/performance/noAwaitInLoops: two files at most
		if (!(await isThere(bucket, file))) {
			missing.push(file);
		}
	}
	if (missing.some(({ kind }) => kind === "bsp")) {
		const taken = await nameInUse(map);
		if (taken) {
			throw new MapAddRefused(taken);
		}
	}
	// The mesh before the map: a server that gets the map asks for it at once,
	// and if there is none it asks again only a day later.
	const order = missing.toSorted(
		(a, b) => Number(a.kind === "bsp") - Number(b.kind === "bsp")
	);
	for (const file of order) {
		// biome-ignore lint/performance/noAwaitInLoops: one file in memory at a time
		await publish(run, bucket, file);
	}
	return done(
		missing.length > 0
			? "On FastDL: game servers and players can download it."
			: "The same file is already on FastDL."
	);
};
