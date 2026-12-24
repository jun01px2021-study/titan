// The pictures in members' own themes (#1783) when something else removes
// them: the uploader, staff after a report, or the deletion of the account.
// Apart from ./designs so account deletion can use it without the rest.
import { isKnownPiece } from "@hype/contracts/flair-catalog";
import { cleanLook, plainScene } from "@hype/contracts/theme-look";
import { type mongoose, ProfileModel, ThemeDesignModel } from "@hype/db";

import { removeUnusedPictures } from "../../social/draft-pictures";

type UserId = mongoose.Types.ObjectId;

/** The blend that takes the picture's place, when `raw` shows it. */
function sceneWithout(raw: unknown, uploadId: string) {
	const look = cleanLook(raw, isKnownPiece);
	return look?.scene.kind === "picture" && look.scene.upload === uploadId
		? plainScene(look)
		: undefined;
}

/** The copies of worn designs on a Profile: its own page, the website. */
const COPIES = ["own", "siteOwn"] as const;

/**
 * A picture upload was removed: every design that shows it, and the worn ones,
 * keeps its colours and pieces and gets a plain blend for its scene.
 */
export async function forgetRemovedThemePicture(
	ownerId: UserId | string,
	uploadId: string
): Promise<void> {
	const [designs, profile] = await Promise.all([
		ThemeDesignModel.find({
			$or: [
				{ "draft.scene.upload": uploadId },
				{ "look.scene.upload": uploadId },
			],
			userId: ownerId,
		})
			.select({ draft: 1, look: 1 })
			.lean<{ _id: UserId; draft?: unknown; look?: unknown }[]>(),
		ProfileModel.findOne(
			{
				$or: COPIES.map((copy) => ({
					[`flair.${copy}.look.scene.upload`]: uploadId,
				})),
				userId: ownerId,
			},
			{ flair: 1 }
		).lean<{
			flair?: Partial<Record<(typeof COPIES)[number], { look?: unknown }>>;
		}>(),
	]);
	const writes = designs.flatMap(({ _id, draft, look }) =>
		Object.entries({ draft, look }).flatMap(([key, raw]) => {
			const scene = sceneWithout(raw, uploadId);
			return scene
				? [
						ThemeDesignModel.updateOne(
							{ _id, [`${key}.scene.upload`]: uploadId },
							{ $set: { [`${key}.scene`]: scene } }
						).exec(),
					]
				: [];
		})
	);
	for (const copy of COPIES) {
		const worn = sceneWithout(profile?.flair?.[copy]?.look, uploadId);
		if (worn) {
			const scene = `flair.${copy}.look.scene`;
			writes.push(
				ProfileModel.updateOne(
					{ [`${scene}.upload`]: uploadId, userId: ownerId },
					{ $set: { [scene]: worn } }
				).exec()
			);
		}
	}
	await Promise.all(writes);
}

/** Account deletion: every design of the player, then their unused pictures. */
export async function eraseDesigns(userId: UserId): Promise<number> {
	const rows = await ThemeDesignModel.find({ userId })
		.select({ pictures: 1 })
		.lean<{ pictures?: string[] }[]>();
	const { deletedCount } = await ThemeDesignModel.deleteMany({ userId });
	await removeUnusedPictures(
		userId,
		rows.flatMap((row) => row.pictures ?? [])
	);
	return deletedCount;
}
