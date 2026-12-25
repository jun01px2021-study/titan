// The game files of an accepted Trail or Emote (#1630): a material and the
// texture it shows, both made here from the picture the player uploaded. The
// path is built from the item's function and must be in the folder of its kind;
// the material's words are the ones below and nothing a player wrote.
import {
	DESIGN_PICTURE_MIN,
	designerKind,
	designerKindForItemType,
} from "@hype/contracts/workshop-designer";
import { MediaUploadModel } from "@hype/db";
import { Image } from "bun";

import { isSafeContentPath } from "../../content/manifest";
import { mediaBucket, UPLOADS_PREFIX } from "../../media/storage";
import { type GameFile, gameFile } from "./game-file";
import { decodePng } from "./png";
import { PublishRefused, PublishWait } from "./targets";
import { encodeVtf } from "./vtf";

const ITEM_MATERIAL =
	/^materials\/(Titan2\/Content\/Items\/(?:emote|trail)\/[A-Za-z0-9_-]{1,64})\.vmt$/u;
const MATERIAL_END = /\.vmt$/u;
/** More than the largest picture the site keeps. */
const MAX_PIXELS = 4096 * 4096;

/** The texture lies next to its material. */
export const texturePath = (material: string): string =>
	material.replace(MATERIAL_END, ".vtf");

export const isMaterialPath = (path: string): boolean =>
	MATERIAL_END.test(path);

/** The material an item's function names; null for a kind without one. */
export function gameMaterialPath(item: {
	function?: string | null;
	type?: string | null;
}): string | null {
	const picture = designerKindForItemType(item.type ?? "")?.picture;
	if (!picture?.folder) {
		return null;
	}
	const fn = (item.function ?? "").trim();
	return picture.reads === "path" ? fn : `${picture.folder}${fn}.vmt`;
}

/** A trail lies flat along the way; an emote always faces the one looking. */
const materialText = (kind: "emote" | "trail", texture: string): string =>
	[
		'"Sprite"',
		"{",
		`\t"$basetexture" "${texture}"`,
		`\t"$spriteorientation" "${kind === "trail" ? "oriented" : "vp_parallel"}"`,
		'\t"$spriteorigin" "[ 0.50 0.50 ]"',
		...(kind === "trail" ? [] : ['\t"$translucent" 1']),
		"}",
		"",
	].join("\n");

/** The stored picture, `size` pixels a side. */
async function pixelsOf(picture: string, size: number) {
	const bucket = mediaBucket();
	if (!bucket) {
		throw new PublishWait("The site's picture storage is not set up.");
	}
	const key = `${UPLOADS_PREFIX}${picture}.webp`;
	const row = await MediaUploadModel.exists({
		key,
		removedAt: { $exists: false },
	});
	const stored = row ? await bucket.storage.get(key) : null;
	if (!stored) {
		throw new PublishRefused("The picture is not there any more.");
	}
	try {
		return decodePng(
			await new Image(new Uint8Array(stored), { maxPixels: MAX_PIXELS })
				.resize(size, size, { fit: "fill" })
				.png()
				.bytes()
		);
	} catch (error) {
		throw new PublishRefused("The picture could not be read.", {
			cause: error,
		});
	}
}

/** The material at `path`, then its texture, made from the uploaded picture. */
export async function makePictureFiles(
	path: string,
	picture: string
): Promise<GameFile[]> {
	const texture = ITEM_MATERIAL.exec(path)?.[1];
	if (!(texture && isSafeContentPath(path))) {
		throw new PublishRefused(
			`"${path}" is not a file name the game can use for a picture. Correct the item's function in the Item Editor, then retry.`
		);
	}
	if (!picture) {
		throw new PublishRefused(
			`No picture was made in the Item Designer for ${path}. Add the file by hand, then retry.`
		);
	}
	const kind = path.includes("/trail/") ? "trail" : "emote";
	const size = designerKind(kind).picture?.size ?? DESIGN_PICTURE_MIN;
	const pixels = await pixelsOf(picture, size);
	return [
		gameFile(path, new TextEncoder().encode(materialText(kind, texture))),
		gameFile(texturePath(path), encodeVtf(pixels)),
	];
}
