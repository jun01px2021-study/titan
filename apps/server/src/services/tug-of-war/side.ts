// Picking a side of Black vs White (#380): once per event, for good.
import { DomainError } from "@hype/contracts/errors";
import { TUG_SIDE_NAMES, type TugSide } from "@hype/contracts/tug-of-war-rules";
import { TugEventModel, TugPlayerModel } from "@hype/db";
import { isDuplicateKeyError } from "@hype/db/lib/errors";

export interface TugViewer {
	steamId: string;
	userId: string;
}

/** Only XP earned from `now` on counts for the side. */
export async function pickSide(
	viewer: TugViewer,
	input: { eventId: string; side: TugSide },
	now: Date = new Date()
): Promise<void> {
	const { eventId, side } = input;
	const isOpen = await TugEventModel.exists({
		_id: eventId,
		endsAt: { $gt: now },
		status: "live",
	});
	if (!isOpen) {
		throw new DomainError(409, "TUG_OVER", "This event is over.");
	}
	try {
		await TugPlayerModel.create({
			eventId,
			pickedAt: now,
			side,
			steamId: viewer.steamId,
			userId: viewer.userId,
		});
	} catch (error) {
		if (!isDuplicateKeyError(error)) {
			throw error;
		}
		const picked = await TugPlayerModel.findOne(
			{ eventId, userId: viewer.userId },
			{ side: 1 }
		).lean();
		if (picked?.side !== side) {
			// biome-ignore lint/style/useErrorCause: `cause` is the 5th constructor argument
			throw new DomainError(
				409,
				"TUG_SIDE_PICKED",
				`You already play for ${TUG_SIDE_NAMES[side === "black" ? "white" : "black"]}. A side cannot be changed.`,
				undefined,
				{ cause: error }
			);
		}
	}
}
