// The picture behind a feed post that has none of its own in the payload
// (#1739): the map of a finished mission and a screenshot from the wall. Read
// when the posts load, so a picture staff take off the wall is gone here too.
import { GalleryImageModel } from "@hype/db";

import { GALLERY_MEDIA_BASE } from "../gallery/images-keys";
import { coverFor, mapCovers } from "../maps/covers";
import type { NamedThings } from "./system-posts";

interface PicturedPost {
	_id: unknown;
	kind?: string | null;
	payload?: unknown;
}

/** The newest thing a post names. */
const newest = ({ payload }: PicturedPost) =>
	(payload as Partial<NamedThings> | null | undefined)?.things?.[0];

/** Post id → the address of its picture. */
export async function loadPostPictures(
	posts: readonly PicturedPost[]
): Promise<Map<string, string>> {
	const missions = posts.filter(({ kind }) => kind === "mission_done");
	const shots = posts.filter(({ kind }) => kind === "screenshot_shared");
	const keys = shots.flatMap((post) => newest(post)?.id ?? []);
	const [covers, onWall] = await Promise.all([
		missions.length > 0 ? mapCovers() : new Map<string, string>(),
		keys.length > 0
			? GalleryImageModel.distinct("key", {
					hidden: false,
					key: { $in: keys },
					set: "weare",
				})
			: [],
	]);
	const pictures = new Map<string, string>();
	for (const post of missions) {
		const map = newest(post)?.map;
		const cover = map && coverFor(covers, map);
		if (cover) {
			pictures.set(String(post._id), cover);
		}
	}
	const shown = new Set(onWall.map(String));
	for (const post of shots) {
		const key = newest(post)?.id;
		if (key && shown.has(key)) {
			pictures.set(
				String(post._id),
				`${GALLERY_MEDIA_BASE}/weare/960/${key}.webp`
			);
		}
	}
	return pictures;
}
