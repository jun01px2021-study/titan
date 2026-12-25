// The game files of an accepted item (#679): which one the item plays, and
// the checks it has to pass before it goes anywhere. The path is built from
// the item's kind and function and must be a sound in the item folder; the
// bytes are the Item Designer's WAV (checked again here) made into an MP3.
// A Trail or an Emote has a material and a texture: ./picture-file.ts.
// Nothing else, no script and no program, can get through.
import {
	ITEM_KIND_BY_ID,
	itemKindOf,
	itemSoundPath,
} from "@hype/contracts/staff-item-kinds";
import { designerKind } from "@hype/contracts/workshop-designer";
import {
	type mongoose,
	type WorkshopPublishRow,
	WorkshopUploadModel,
} from "@hype/db";

import { isSafeContentPath } from "../../content/manifest";
import { uploadKey, uploadStorage } from "../upload-storage";
import { LIVE, type UploadDoc } from "../uploads";
import { parseDesignerWav, WavError } from "../wav";
import { isMp3 } from "./encode";
import { type GameFile, gameFile, sha256Of } from "./game-file";
import {
	gameMaterialPath,
	isMaterialPath,
	makePictureFiles,
} from "./picture-file";
import { PublishRefused, publishTargets } from "./targets";

const ITEM_SOUND =
	/^sound\/Titan2\.1\/Content\/Items\/\d{1,3}\/[A-Za-z0-9_-]{1,64}\.mp3$/u;
const MAX_MP3_BYTES = 5 * 1024 * 1024;

interface ItemRef {
	function?: string | null;
	type?: string | null;
}

const kindOf = (item: ItemRef) =>
	itemKindOf(item.type ?? "", item.function ?? "");

/** The sound an item plays, relative to tf/; null for one without a sound. */
export function gameSoundPath(item: ItemRef): string | null {
	const path = itemSoundPath(kindOf(item), item.function ?? "");
	return path ? `sound/${path}` : null;
}

/** The file an item names that this job can make; null without one. */
export const madeFilePath = (
	item: ItemRef,
	row: Pick<WorkshopPublishRow, "picture">
): string | null =>
	gameSoundPath(item) ?? (row.picture ? gameMaterialPath(item) : null);

/** The item shows a sprite or material: staff add one that was not made here. */
export function needsArtFile(item: ItemRef): boolean {
	const { input } = ITEM_KIND_BY_ID[kindOf(item)];
	return input === "sprite" || input === "material";
}

async function uploadedWav(
	uploadId: mongoose.Types.ObjectId
): Promise<Uint8Array<ArrayBuffer>> {
	const doc = await WorkshopUploadModel.findOne({
		...LIVE,
		_id: uploadId,
	}).lean<UploadDoc>();
	const stored = doc
		? await uploadStorage().get(uploadKey(String(uploadId)))
		: null;
	if (!(doc && stored)) {
		throw new PublishRefused("The uploaded sound is not there any more.");
	}
	const bytes = new Uint8Array(stored);
	if (sha256Of(bytes) !== doc.sha256) {
		throw new PublishRefused(
			"The stored sound is not the file that was uploaded."
		);
	}
	try {
		parseDesignerWav(bytes, designerKind(doc.kind));
	} catch (error) {
		if (error instanceof WavError) {
			throw new PublishRefused(`${error.message}.`, { cause: error });
		}
		throw error;
	}
	return bytes;
}

/** The checked MP3 for `path`, made from the submission's upload. */
async function makeSoundFile(
	path: string,
	uploadId: mongoose.Types.ObjectId | null
): Promise<GameFile> {
	if (!(ITEM_SOUND.test(path) && isSafeContentPath(path))) {
		throw new PublishRefused(
			`"${path}" is not a sound file name the game can use. Correct the item's function in the Item Editor, then retry.`
		);
	}
	if (!uploadId) {
		throw new PublishRefused(
			`No sound was uploaded with this submission and the launcher pack has no ${path}. Add the file by hand, then retry.`
		);
	}
	const bytes = await publishTargets().encode(await uploadedWav(uploadId));
	if (!isMp3(bytes) || bytes.length > MAX_MP3_BYTES) {
		throw new PublishRefused("The sound did not convert to a usable MP3.");
	}
	return gameFile(path, bytes);
}

/** The checked files of an item, the one at `path` first. */
export async function makeGameFiles(
	path: string,
	{ picture, uploadId }: Pick<WorkshopPublishRow, "picture" | "uploadId">
): Promise<GameFile[]> {
	return isMaterialPath(path)
		? await makePictureFiles(path, picture)
		: [await makeSoundFile(path, uploadId)];
}
