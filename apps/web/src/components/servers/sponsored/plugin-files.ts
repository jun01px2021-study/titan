// The files of a plugin a sponsor picked (titantf/titan#672): where each one
// goes, before anything is sent. The API checks all of it again. Unit-tested.
import { placeUpload } from "@hype/contracts/plugin-upload-paths";
import { planSponsoredPlugin } from "@hype/contracts/sponsored-plugin-uploads";
import type { PluginUploadCheck } from "@hype/contracts/staff-plugin-uploads";

import type { PickedFile } from "../admin/plugin-uploads/picked-files";

const SOURCE_RE = /\.(?:sp|inc)$/i;
const TEXT_RE = /\.txt$/i;
/** Enough to tell gamedata from a config, as the API does. */
const HEAD_BYTES = 4096;

/** A .txt without a folder gets the one its text belongs in. */
export async function placePicked(
	files: readonly PickedFile[]
): Promise<PickedFile[]> {
	return await Promise.all(
		files.map(async ({ file, path }) => {
			if (!TEXT_RE.test(path)) {
				return { file, path };
			}
			const head = await file.slice(0, HEAD_BYTES).text();
			return { file, path: placeUpload(path, head).path ?? path };
		})
	);
}

/** Each file with its place, or why it cannot go to a server. */
export const checkPicked = (
	files: readonly PickedFile[]
): PluginUploadCheck["files"] =>
	files.map(({ file, path }) => {
		const place = placeUpload(path);
		return {
			...place,
			name: path,
			size: file.size,
			skipped:
				place.skipped && SOURCE_RE.test(path)
					? "Source, for staff to read"
					: place.skipped,
		};
	});

/** What is sent, and why it cannot be sent yet; null when it can. */
export function planPicked(files: readonly PickedFile[]): {
	problem: string | null;
	send: PickedFile[];
} {
	const plan = planSponsoredPlugin(
		files.map(({ file, path }) => ({ name: path, size: file.size }))
	);
	const names = new Set(plan.files.map(({ name }) => name));
	return {
		problem: plan.problem,
		send: files.filter(({ path }) => names.has(path)),
	};
}
