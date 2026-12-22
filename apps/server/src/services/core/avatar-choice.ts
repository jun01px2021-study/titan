// The Loadout's Avatar slot (#434): which picture a player shows. The choice
// lives on the profile (`avatarChoice`); the picture it resolves to is written
// into `Profile.avatar` and `User.image`, the fields every player reference
// already reads (user cards, player refs, chat, forum, leaderboards, the
// launcher and the app), so nothing else has to know about it.
//
//   steam    the Steam picture, kept in `Profile.steamAvatar` meanwhile
//   class    a class portrait on a TF2 paint, drawn by this server
//            (./avatar-portrait.ts, GET /api/core/avatar/class/...)
//   loadout  a picture of the player's in-game look, drawn in their browser
//            and sent as a picture upload (services/media)
//
// The Steam sign-in and "Update from Steam" keep `steamAvatar` current and
// leave `avatar` alone unless the kind is "steam" (steamPictureUpdate).

import {
	AVATAR_BACKDROP_IDS,
	AVATAR_CLASSES,
	AVATAR_PICTURE_MIN,
	type AvatarBackdropId,
	type AvatarChoice,
	type AvatarChoiceBody,
	type AvatarClass,
	type AvatarPaintId,
	avatarPaint,
	AVATAR_CHOICE_ERROR_CODES as CODES,
	classPortraitPath,
} from "@hype/contracts/avatar-choice";
import { DomainError } from "@hype/contracts/errors";
import { MediaUploadModel, mongoose, ProfileModel, UserModel } from "@hype/db";

import { absoluteSiteUrl } from "../../lib/site";
import { mediaBucket, UPLOADS_PREFIX } from "../media/storage";
import { removeMedia } from "../media/uploads";

/** What a profile holds about its picture (a lean read or a document). */
export interface AvatarFields {
	avatar?: string | null;
	avatarChoice?: {
		backdrop?: string | null;
		kind?: string | null;
		paint?: string | null;
		tfClass?: string | null;
		upload?: string | null;
	} | null;
	steamAvatar?: string | null;
}

/** True when the profile shows its Steam picture (also before any choice). */
export const showsSteam = (profile: AvatarFields | null | undefined): boolean =>
	(profile?.avatarChoice?.kind ?? "steam") === "steam";

/** The Steam picture of a profile: `avatar` itself while it shows Steam's. */
export const steamPictureOf = (profile: AvatarFields): string =>
	showsSteam(profile) ? (profile.avatar ?? "") : (profile.steamAvatar ?? "");

/** The absolute address of a class portrait (shown on other sites too). */
export const classPortraitUrl = (
	tfClass: AvatarClass,
	paint: AvatarPaintId
): string => absoluteSiteUrl(classPortraitPath(tfClass, paint));

/** A stored class name, or null when it is not one of the nine. */
const classOf = (name: string | null | undefined): AvatarClass | null =>
	AVATAR_CLASSES.find((c) => c === name) ?? null;

/** The backdrop of a titan 3D avatar; one saved before there were any: team. */
const backdropOf = (id: string | null | undefined): AvatarBackdropId =>
	AVATAR_BACKDROP_IDS.find((b) => b === id) ?? "team";

/** The choice as the API answers it. */
export function avatarChoiceOf(profile: AvatarFields): AvatarChoice {
	const choice = profile.avatarChoice;
	const kind =
		choice?.kind === "class" || choice?.kind === "loadout"
			? choice.kind
			: "steam";
	return {
		avatar: profile.avatar ?? "",
		backdrop: kind === "loadout" ? backdropOf(choice?.backdrop) : null,
		kind,
		paint: kind === "class" ? (avatarPaint(choice?.paint)?.id ?? null) : null,
		steamAvatar: steamPictureOf(profile),
		tfClass: kind === "steam" ? null : classOf(choice?.tfClass),
	};
}

/**
 * The update a fresh Steam picture makes: `steamAvatar` always, `avatar` only
 * while the player shows Steam's (pass the profile's current choice).
 */
export function steamPictureUpdate(
	profile: AvatarFields | null | undefined,
	picture: string
): { avatar?: string; steamAvatar: string } {
	return showsSteam(profile)
		? { avatar: picture, steamAvatar: picture }
		: { steamAvatar: picture };
}

/** The address of the player's own still picture upload `id`, or a 404/422. */
async function uploadedPicture(userId: string, id: string): Promise<string> {
	const bucket = mediaBucket();
	const row = bucket
		? await MediaUploadModel.findOne({
				animated: false,
				key: `${UPLOADS_PREFIX}${id}.webp`,
				removedAt: { $exists: false },
				userId: new mongoose.Types.ObjectId(userId),
			})
				.select({ height: 1, key: 1, width: 1 })
				.lean<{ height: number; key: string; width: number }>()
		: null;
	if (!(bucket && row)) {
		throw new DomainError(
			404,
			CODES.uploadNotFound,
			"That picture was not found. Draw it again and save."
		);
	}
	if (row.width !== row.height || row.width < AVATAR_PICTURE_MIN) {
		throw new DomainError(
			422,
			CODES.uploadShape,
			`The picture must be a square of at least ${AVATAR_PICTURE_MIN} pixels.`
		);
	}
	return bucket.publicUrl(row.key);
}

/** Takes the last "My loadout" picture out of storage; a failure is harmless. */
async function dropUpload(userId: string, id: string | null | undefined) {
	if (!id) {
		return;
	}
	try {
		await removeMedia({ id: userId, staff: false }, id);
	} catch {
		// Already removed (by the player or staff) or storage is down: the
		// row stays and counts as before.
	}
}

/**
 * Saves the player's choice and shows its picture everywhere. Answers the
 * choice as saved. A "My loadout" picture that is replaced is removed.
 */
export async function chooseAvatar(
	userId: string,
	body: AvatarChoiceBody
): Promise<AvatarChoice> {
	const profile = await ProfileModel.findOne({
		userId: new mongoose.Types.ObjectId(userId),
	})
		.select({ avatar: 1, avatarChoice: 1, steamAvatar: 1 })
		.lean<AvatarFields & { _id: mongoose.Types.ObjectId }>();
	if (!profile) {
		throw new DomainError(404, "PROFILE_NOT_FOUND", "Profile not found");
	}
	const steamAvatar = steamPictureOf(profile);
	let avatar = steamAvatar;
	let choice: Record<string, unknown> = { kind: "steam" };
	if (body.kind === "class") {
		avatar = classPortraitUrl(body.tfClass, body.paint);
		choice = { kind: body.kind, paint: body.paint, tfClass: body.tfClass };
	} else if (body.kind === "loadout") {
		avatar = await uploadedPicture(userId, body.upload);
		choice = {
			backdrop: body.backdrop,
			kind: body.kind,
			tfClass: body.tfClass,
			upload: body.upload,
		};
	}
	await ProfileModel.updateOne(
		{ _id: profile._id },
		{
			$set: {
				avatar,
				avatarChoice: { ...choice, at: new Date() },
				steamAvatar,
			},
		}
	);
	await UserModel.updateOne(
		{ _id: new mongoose.Types.ObjectId(userId) },
		{ $set: { image: avatar || null } }
	);
	const old = profile.avatarChoice;
	if (old?.kind === "loadout" && old.upload !== choice.upload) {
		await dropUpload(userId, old.upload);
	}
	return avatarChoiceOf({ avatar, avatarChoice: choice, steamAvatar });
}

/**
 * A picture upload was removed (by its player or by staff): a profile that
 * shows it as "My loadout" goes back to its Steam picture.
 */
export async function forgetRemovedAvatar(uploadId: string): Promise<void> {
	const profiles = await ProfileModel.find({
		"avatarChoice.kind": "loadout",
		"avatarChoice.upload": uploadId,
	})
		.select({ avatar: 1, avatarChoice: 1, steamAvatar: 1, userId: 1 })
		.lean<(AvatarFields & { userId?: mongoose.Types.ObjectId })[]>();
	await Promise.all(
		profiles.map(async (profile) => {
			const avatar = steamPictureOf(profile);
			await ProfileModel.updateOne(
				{ "avatarChoice.upload": uploadId, userId: profile.userId },
				{ $set: { avatar, avatarChoice: { at: new Date(), kind: "steam" } } }
			);
			if (profile.userId) {
				await UserModel.updateOne(
					{ _id: profile.userId },
					{ $set: { image: avatar || null } }
				);
			}
		})
	);
}
