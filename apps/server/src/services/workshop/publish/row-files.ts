// The game files one publishing row stands for (#679, #1630): a sound, or a
// material with its texture. What was written about each is on the row, so a
// removal finds the same files again.
import type { WorkshopPublishRow } from "@hype/db";

import type { GameFile } from "./game-file";
import { isMaterialPath, texturePath } from "./picture-file";

type FileFields = Pick<
	WorkshopPublishRow,
	"_id" | "packOwned" | "path" | "sha256" | "texture"
>;

export interface RowFile {
	/** The id of its entry in the game servers' file list. */
	entryId: WorkshopPublishRow["_id"];
	/** Its entry in the launcher pack was added by this row. */
	owned: boolean;
	/** Where the row keeps `owned`. */
	ownedField: "packOwned" | "texture.packOwned";
	path: string;
	sha256: string;
	type: "material" | "sound";
}

/** What a row without files holds. */
export const NO_FILES = { path: "", sha256: "", texture: null };

/** The files of a row, the one its item names first; empty without any. */
export function rowFiles(row: FileFields): RowFile[] {
	if (row.path === "") {
		return [];
	}
	const type = isMaterialPath(row.path) ? "material" : "sound";
	const first: RowFile = {
		entryId: row._id,
		owned: row.packOwned,
		ownedField: "packOwned",
		path: row.path,
		sha256: row.sha256,
		type,
	};
	return row.texture
		? [
				first,
				{
					entryId: row.texture.entryId,
					owned: row.texture.packOwned,
					ownedField: "texture.packOwned",
					path: texturePath(row.path),
					sha256: row.texture.sha256,
					type,
				},
			]
		: [first];
}

/** Are these the files the row was checked with? */
export function sameFiles(
	row: FileFields,
	files: readonly GameFile[]
): boolean {
	const kept = rowFiles(row);
	return (
		kept.length === files.length &&
		files.every(({ path, sha256 }, index) => {
			const file = kept[index];
			return file?.path === path && file.sha256 === sha256;
		})
	);
}
