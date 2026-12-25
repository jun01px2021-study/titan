// What the holder of a Hunt Card hears (#2027): on the site, and on Discord
// when they linked it and let Titan message them. Both are written in the
// caller's transaction, so nobody hears of something that did not happen.
import { HUNT_PATH, huntCardName } from "@hype/contracts/hunt";
import { HUNT_KEEP_MINUTES } from "@hype/contracts/hunt-limits";
import { AccountModel, type mongoose, SupportRelayModel } from "@hype/db";

import { notify } from "../core/notifications";
import { SITE_URL } from "../support/constants";
import type { Id } from "./hunts";

type Session = mongoose.ClientSession;

interface Note {
	message: string;
	title: string;
	type: string;
}

const TIME = new Intl.DateTimeFormat("en-GB", {
	day: "numeric",
	hour: "2-digit",
	minute: "2-digit",
	month: "long",
	timeZone: "UTC",
});

export const warnNote = (card: number, leavesAt: Date): Note => ({
	message: `Play ${HUNT_KEEP_MINUTES} minutes on a Titan server before ${TIME.format(leavesAt)} UTC, or the ${huntCardName(card)} goes back into play and anybody can find it.`,
	title: `Play to keep your ${huntCardName(card)}`,
	type: "hunt.card.leaves",
});

export const backNote = (card: number, why: "banned" | "idle"): Note => ({
	message:
		why === "idle"
			? "You did not play in time, so it will be hidden on one of our servers again. You can find it again too."
			: "A banned account can't keep a card of the hunt that runs.",
	title: `Your ${huntCardName(card)} went back into play`,
	type: "hunt.card.left",
});

export async function tellHolder(
	userId: Id,
	note: Note,
	session: Session
): Promise<void> {
	await notify(
		{ ...note, category: "items", href: HUNT_PATH, recipientId: userId },
		session
	);
	const link = await AccountModel.findOne(
		{ messageMe: true, providerId: "discord", userId },
		"accountId",
		{ session }
	).lean<{ accountId: string } | null>();
	if (!link) {
		return;
	}
	await SupportRelayModel.create(
		[
			{
				channel: "discord",
				target: link.accountId,
				text: [
					`${note.title}. ${note.message}`,
					`The Hunt: <${SITE_URL}${HUNT_PATH}>`,
					`You get this because you let Titan message you on Discord. Turn it off: <${SITE_URL}/settings/connections>`,
				].join("\n"),
			},
		],
		{ session }
	);
}
