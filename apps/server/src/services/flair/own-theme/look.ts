// A look as the designer page sends it, turned into one we store: the picture
// is looked up among the player's own uploads, which passed the upload checks
// (services/media), and its address is written here, never taken from the
// request.
import { isKnownPiece } from "@hype/contracts/flair-catalog";
import type { ThemeLookPart } from "@hype/contracts/theme-designs";
import {
	cleanLook,
	plainScene,
	THEME_PICTURE_MIN_WIDTH,
	type ThemeLook,
	type ThemeScene,
} from "@hype/contracts/theme-look";
import type { ThemeLookInput } from "@hype/contracts/theme-look-schemas";
import { readableLook, type ThemeFixes } from "@hype/contracts/theme-readable";
import type { mongoose } from "@hype/db";

import { ownStillPicture } from "../own-picture";
import { ownedFlairIds } from "../ownership";
import { pictureNotFound, pictureTooSmall } from "./errors";
import { keepOwned } from "./parts";

type UserId = mongoose.Types.ObjectId;
type SentScene = ThemeLookInput["scene"];

/** The scene with its picture's public address, or a 404/400. */
async function sceneOf(userId: UserId, sent: SentScene): Promise<ThemeScene> {
	if (sent.kind !== "picture") {
		return sent;
	}
	const picture = await ownStillPicture(userId, sent.upload);
	if (!picture) {
		throw pictureNotFound();
	}
	if (picture.width < THEME_PICTURE_MIN_WIDTH) {
		throw pictureTooSmall();
	}
	return { ...sent, url: picture.url };
}

/**
 * The look as sent, for a draft: known parts only. A piece the player does
 * not own may stay in a draft, so they can try it on; saving drops it.
 */
export async function draftLook(
	userId: UserId,
	sent: ThemeLookInput
): Promise<ThemeLook> {
	const scene = await sceneOf(userId, sent.scene);
	const look =
		cleanLook({ ...sent, scene }, isKnownPiece) ??
		// A ready-made scene or a theme that is not in the catalogue.
		cleanLook({ ...sent, scene: plainScene(sent) }, isKnownPiece);
	if (!look) {
		throw pictureNotFound();
	}
	return look;
}

export interface FinishedLook {
	dropped: ThemeLookPart[];
	fixes: ThemeFixes;
	look: ThemeLook;
}

/** The look as it is saved: readable colours and only parts they own. */
export async function finishedLook(
	owner: { steamId: string; userId: UserId },
	sent: ThemeLookInput
): Promise<FinishedLook> {
	const [draft, { ids }] = await Promise.all([
		draftLook(owner.userId, sent),
		ownedFlairIds(owner.steamId),
	]);
	const { fixes, look } = readableLook(draft);
	return { ...keepOwned(look, (id) => ids.has(id)), fixes };
}
