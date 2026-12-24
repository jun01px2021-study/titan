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
//            with nothing behind it and sent as a picture upload
//            (services/media); ./avatar-look.ts puts the backdrop they wear
//            behind it
//
// The Steam sign-in and "Update from Steam" keep `steamAvatar` current and
// leave `avatar` alone unless the kind is "steam" (steamPictureUpdate).

import {
	AVATAR_CLASSES,
	AVATAR_PICTURE_MIN,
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
import type { FlairRow } from "../flair/ref";
import {
	type MediaBucket,
	mediaBucket,
	UPLOADS_PREFIX,
} from "../media/storage";
import { removeMedia } from "../media/uploads";
import { drawnLook, dropDrawn } from "./avatar-look";

/** What a profile holds about its picture (a lean read or a document). */
export interface AvatarFields {
	avatar?: string | null;
	avatarChoice?: {
		drawn?: string[] | null;
		kind?: string | null;
		paint?: string | null;
		team?: string | null;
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

/** The choice as the API answers it. */
export function avatarChoiceOf(profile: AvatarFields): AvatarChoice {
	const choice = profile.avatarChoice;
	const kind =
		choice?.kind === "class" || choice?.kind === "loadout"
			? choice.kind
			: "steam";
	return {
		avatar: profile.avatar ?? "",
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

/** The bucket with the player's own still picture upload `id`, or a 404/422. */
async function bucketWith(userId: string, id: string): Promise<MediaBucket> {
	const bucket = mediaBucket();
	const row = bucket
		? await MediaUploadModel.findOne({
				animated: false,
				key: `${UPLOADS_PREFIX}${id}.webp`,
				removedAt: { $exists: false },
				userId: new mongoose.Types.ObjectId(userId),
			})
				.select({ height: 1, width: 1 })
				.lean<{ height: number; width: number }>()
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
	return bucket;
}

/** Takes a Titan 3D avatar's pictures out of storage; a failure is harmless. */
async function dropPictures(
	userId: string,
	{ drawn, upload }: NonNullable<AvatarFields["avatarChoice"]>
) {
	await dropDrawn(drawn);
	if (!upload) {
		return;
	}
	try {
		await removeMedia({ id: userId, staff: false }, upload);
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
		.select({
			avatar: 1,
			avatarChoice: 1,
			flair: 1,
			plusUntil: 1,
			steamAvatar: 1,
		})
		.lean<AvatarFields & FlairRow & { _id: mongoose.Types.ObjectId }>();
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
		const { kind, team, tfClass, upload } = body;
		const bucket = await bucketWith(userId, upload);
		const key = await drawnLook(bucket, { team, upload }, profile);
		avatar = bucket.publicUrl(key);
		choice = { drawn: [key], kind, team, tfClass, upload };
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
		await dropPictures(userId, old);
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
			await dropDrawn(profile.avatarChoice?.drawn);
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

/** Account deletion: the pictures of the player's Titan 3D avatar. */
export async function eraseAvatarPictures(
	userId: mongoose.Types.ObjectId
): Promise<void> {
	const profile = await ProfileModel.findOne({ userId })
		.select({ avatarChoice: 1 })
		.lean<AvatarFields>();
	if (profile?.avatarChoice?.kind === "loadout") {
		await dropPictures(String(userId), profile.avatarChoice);
	}
}
