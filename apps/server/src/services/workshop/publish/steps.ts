// The steps that publish an accepted item (#679). Each can run again after a
// crash at any point: what it is about to create is written on the row
// first, a file that is there already is recognised, and nothing that exists
// is ever replaced. A step that cannot go on throws `PublishWait` (missing
// setting, not served yet) or `PublishRefused` (staff have to act).
import {
	GameContentFileModel,
	StoreItemModel,
	type WorkshopPublishRow,
} from "@hype/db";
import { isDuplicateKeyError } from "@hype/db/lib/errors";

import { type ContentFileInput, contentUrl } from "../../content/manifest";
import {
	fileAt,
	PackPathTakenError,
	packBaseUrl,
	packFiles,
	patchPack,
} from "../../content/patch";
import type { ItemActor } from "../../inventory/staff-items/audit";
import { setStaffItemRetired } from "../../inventory/staff-items/lifecycle";
import { updateStaffItem } from "../../inventory/staff-items/mutations";
import { automaticActor } from "../../inventory/staff-items/workshop-backfill";
import {
	type GameFile,
	gameSoundPath,
	makeGameFile,
	needsArtFile,
} from "./file";
import {
	bucketFor,
	fastdlKey,
	fastdlUrl,
	LAUNCHER_PACK,
	PublishRefused,
	PublishWait,
	publishTargets,
} from "./targets";

/** One row being worked on. */
export interface PublishRun {
	file?: GameFile;
	row: WorkshopPublishRow;
	/** Write to the row and read it back; throws when a newer request is there. */
	save: (set: Record<string, unknown>) => Promise<void>;
}

export interface StepResult {
	message: string;
	/** Credits in cents the item is for sale at now. */
	price?: number;
	state: "done" | "skipped";
}
export type PublishStep = (run: PublishRun) => Promise<StepResult>;

export const done = (message = ""): StepResult => ({ message, state: "done" });
const skipped = (message = ""): StepResult => ({ message, state: "skipped" });

/** The shop step's message; the price goes beside it as a number (#1114). */
export const FOR_SALE = "For sale";

const PUBLISH_REASON = "Its Workshop files are published";
const RESTORE_REASON = "Accepted in the Workshop again";

/** Whose files these are in the buckets. */
export const ownerOf = (row: WorkshopPublishRow): string =>
	`workshop-${row._id}`;

interface PublishedItem {
	function?: string | null;
	price?: number | null;
	retiredAt?: Date | null;
	type?: string | null;
}

async function storeItem(row: WorkshopPublishRow): Promise<PublishedItem> {
	const item = await StoreItemModel.findById(row.itemId).lean<PublishedItem>();
	if (!item) {
		throw new PublishRefused("The store item is not there any more.");
	}
	return item;
}

/** The history's actor for what this job does. */
export async function publishActor(): Promise<ItemActor> {
	const actor = await automaticActor("Workshop publishing (automatic)");
	if (!actor) {
		throw new PublishWait("There is no root or admin account to record.");
	}
	return actor;
}

/** The game file, made once per run and always the one that was checked. */
async function fileOf(run: PublishRun): Promise<GameFile> {
	if (!run.file) {
		const file = await makeGameFile(run.row.path, run.row.uploadId);
		if (file.sha256 !== run.row.sha256) {
			throw new PublishRefused(
				"The sound converts to a different file than the one that was checked. Close the submission and accept it again."
			);
		}
		run.file = file;
	}
	return run.file;
}

export const checkStep: PublishStep = async (run) => {
	const { row } = run;
	const item = await storeItem(row);
	const path = gameSoundPath(item);
	if (!path) {
		await run.save({ path: "" });
		return needsArtFile(item)
			? skipped(
					"The Workshop takes no sprite or material files: make sure its files are in the launcher pack and on FastDL."
				)
			: skipped("This item has no file.");
	}
	const started = Boolean(row.fastdlAt || row.launcherAt);
	if (!started && fileAt((await packFiles(LAUNCHER_PACK)) ?? [], path)) {
		await run.save({ path: "" });
		return skipped(`${path} is in the launcher pack already.`);
	}
	const file = await makeGameFile(path, row.uploadId);
	if (started && (row.path !== path || row.sha256 !== file.sha256)) {
		throw new PublishRefused(
			`${row.path} is published already, but the item now needs another file. Close the submission and accept it again.`
		);
	}
	await run.save({ path, sha256: file.sha256 });
	run.file = file;
	return done(path);
};

/** A file step of an item without one has nothing to do. */
const withFile =
	(step: PublishStep): PublishStep =>
	(run) =>
		run.row.path === "" ? Promise.resolve(skipped()) : step(run);

const takenBy = (where: string, path: string) =>
	new PublishRefused(
		`${where} already has another file named ${path}. It was left as it is: give the item another function in the Item Editor, then retry.`
	);

export const fastdlStep = withFile(async (run) => {
	const { path, sha256 } = run.row;
	const bucket = bucketFor("fastdl");
	const { bytes } = await fileOf(run);
	const packed = await publishTargets().compress(bytes);
	await run.save({ fastdlAt: run.row.fastdlAt ?? new Date() });
	const put = await bucket.putNew(fastdlKey(path), packed, {
		contentType: "application/octet-stream",
		owner: ownerOf(run.row),
		sha256,
	});
	if (put === "taken") {
		throw takenBy("FastDL", path);
	}
	if (!(await publishTargets().served(fastdlUrl(path)))) {
		throw new PublishWait("Uploaded, but FastDL does not serve it yet.");
	}
	return done(put === "same" ? "The same file was there already." : "");
});

/** The row's own id is the entry's: that is how the undo knows it. */
export const serversStep = withFile(async ({ row: { _id, path } }) => {
	const listed = () =>
		GameContentFileModel.findOne({ path }, { enabled: 1 }).lean<{
			enabled?: boolean;
		}>();
	let entry = await listed();
	if (!entry) {
		try {
			await GameContentFileModel.create({
				_id,
				download: true,
				enabled: true,
				path,
				precache: true,
				type: "sound",
			});
		} catch (error) {
			if (!isDuplicateKeyError(error)) {
				throw error;
			}
		}
		entry = await listed();
	}
	if (!entry?.enabled) {
		throw new PublishRefused(
			`${path} is turned off in the game servers' file list. Turn it on there, then retry.`
		);
	}
	return done("Servers load it from their next map.");
});

/** Where the pack's files are, for one more file next to them. */
export function packTarget(
	files: readonly ContentFileInput[],
	path: string,
	sha256: string
): { key: string; url: string } {
	const base = packBaseUrl(files);
	if (!base) {
		throw new PublishWait(
			`The launcher pack "${LAUNCHER_PACK}" has no files to tell its download address from.`
		);
	}
	const url = contentUrl(base, path, sha256);
	return { key: decodeURIComponent(new URL(url).pathname.slice(1)), url };
}

export const launcherStep = withFile(async (run) => {
	const { path, sha256 } = run.row;
	const files = await packFiles(LAUNCHER_PACK);
	if (!files) {
		throw new PublishWait(`There is no launcher pack "${LAUNCHER_PACK}".`);
	}
	const { key, url } = packTarget(files, path, sha256);
	const bucket = bucketFor("launcher");
	const { bytes } = await fileOf(run);
	await run.save({
		launcherAt: run.row.launcherAt ?? new Date(),
		// Listed by someone else: theirs, and never taken out by the undo.
		packOwned: run.row.packOwned || !fileAt(files, path),
	});
	const put = await bucket.putNew(key, bytes, {
		contentType: "audio/mpeg",
		owner: ownerOf(run.row),
		sha256,
	});
	if (put === "taken") {
		throw takenBy("The launcher's downloads", path);
	}
	// First the file, then the list that names it: no launcher asks too early.
	if (!(await publishTargets().served(url))) {
		throw new PublishWait(
			"Uploaded, but its download address has no file yet."
		);
	}
	try {
		await patchPack(LAUNCHER_PACK, {
			add: { path, sha256, size: bytes.length, url },
		});
	} catch (error) {
		if (error instanceof PackPathTakenError) {
			throw takenBy("The launcher pack", path);
		}
		throw error;
	}
	return done("Launchers download it with their next update.");
});

export const shopStep: PublishStep = async (run) => {
	const { row } = run;
	const itemId = String(row.itemId);
	let item = await storeItem(row);
	if (row.retired) {
		if (item.retiredAt) {
			await setStaffItemRetired(
				await publishActor(),
				itemId,
				false,
				RESTORE_REASON
			);
		}
		await run.save({ retired: false });
	}
	if (row.heldPrice !== null) {
		// A price staff set meanwhile is theirs and stays.
		if (!item.price) {
			await updateStaffItem(await publishActor(), itemId, {
				confirmOwned: true,
				price: row.heldPrice,
				reason: PUBLISH_REASON,
			});
		}
		await run.save({ heldPrice: null });
	}
	item = await storeItem(row);
	if (item.retiredAt) {
		return done("The item is retired, so it is not for sale.");
	}
	return item.price
		? { ...done(FOR_SALE), price: item.price }
		: done("Not for sale in the Shop: it has no price there.");
};
