// The order of a profile's left column (#1613). Only the order is stored
// (Profile.settings.profileSections); the page works out what has something to
// show and where a section made later stands (orderedSections in
// @hype/contracts/profile-sections).
import type { ProfileSectionsSettings } from "@hype/contracts/profile-sections";
import { ProfileModel } from "@hype/db";

import { HttpError } from "../../lib/errors";
import { socialNotFound } from "./errors";

/**
 * Saves the owner's order; none is the default order. Throws 400
 * VALIDATION_ERROR for a repeat, and saves nothing.
 */
export async function saveProfileSections(
	userId: string,
	order: readonly string[]
): Promise<ProfileSectionsSettings> {
	if (new Set(order).size !== order.length) {
		throw new HttpError(400, "VALIDATION_ERROR", "Name each section once.");
	}
	const { matchedCount } = await ProfileModel.updateOne(
		{ userId },
		order.length > 0
			? { $set: { "settings.profileSections": order } }
			: { $unset: { "settings.profileSections": 1 } }
	);
	if (matchedCount === 0) {
		throw socialNotFound("This profile does not exist.");
	}
	return { order: [...order] };
}
