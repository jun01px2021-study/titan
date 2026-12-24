// Read ticks of private messages (#249): from when on two players may see
// that the other read a message. Both need the setting on, and it works both
// ways: with one of them off neither sees anything, and nothing about the
// read is stored where the other's answers or live updates come from.
import { type mongoose, ProfileModel } from "@hype/db";

import { eitherBlocked } from "../block-checks";

type ObjectId = mongoose.Types.ObjectId;

interface TickSettings {
	settings?: { readTicks?: boolean | null };
	settingsUpdatedAt?: { readTicks?: Date };
}

/**
 * Reads from this moment on show, or null when none do. Turned on again,
 * ticks start over: what was read before stays hidden.
 */
export async function ticksSince(
	a: ObjectId,
	b: ObjectId
): Promise<Date | null> {
	const [blocked, profiles] = await Promise.all([
		eitherBlocked(a, b),
		ProfileModel.find(
			{ userId: { $in: [a, b] } },
			{ "settings.readTicks": 1, "settingsUpdatedAt.readTicks": 1 }
		).lean<TickSettings[]>(),
	]);
	if (blocked || profiles.some((row) => row.settings?.readTicks === false)) {
		return null;
	}
	return new Date(
		Math.max(
			0,
			...profiles.map((row) => row.settingsUpdatedAt?.readTicks?.getTime() ?? 0)
		)
	);
}
