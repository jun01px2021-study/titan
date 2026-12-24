// Notifications of sponsored quests: the sponsor when staff decide, when
// nobody looked at it in time and when it is over; the player who was paid.
// The text comes from a pure function (services/notification-copy.test.ts).
import { SPONSORED_QUEST_LIMITS as L } from "@hype/contracts/sponsored-quests";
import type { mongoose } from "@hype/db";

import { notify } from "../core/notifications";
import { usd } from "../player-contracts/money";

type Id = mongoose.Types.ObjectId;

export type SponsoredQuestEvent =
	| { kind: "approved" }
	| { kind: "ended"; paid: number; refundCents: number }
	| { cents: number; kind: "paid"; sponsor: string }
	| { kind: "rejected"; reason: string; refundCents: number }
	| { kind: "takenDown"; reason: string; refundCents: number }
	| { kind: "timedOut"; refundCents: number };

const TYPES: Record<SponsoredQuestEvent["kind"], string> = {
	approved: "sponsored_quest.approved",
	ended: "sponsored_quest.ended",
	paid: "sponsored_quest.paid",
	rejected: "sponsored_quest.rejected",
	takenDown: "sponsored_quest.taken_down",
	timedOut: "sponsored_quest.timed_out",
};

const SENTENCE_END = /[.!?]$/;

const sentence = (text: string) => {
	const t = text.trim();
	return SENTENCE_END.test(t) ? t : `${t}.`;
};

const paidPlayers = (n: number) =>
	n === 0
		? "Nobody finished it."
		: `${n} ${n === 1 ? "player" : "players"} finished it.`;

/** Title and message of a sponsored quest notification. */
export function sponsoredQuestCopy(
	description: string,
	event: SponsoredQuestEvent
): { message: string; title: string } {
	const quest = `"${description}"`;
	switch (event.kind) {
		case "approved":
			return {
				message: `Your sponsored quest ${quest} is live. Players can get it from now on.`,
				title: "Sponsored quest approved",
			};
		case "rejected":
			return {
				message: `Your sponsored quest ${quest} was not approved: ${sentence(event.reason)} You got ${usd(event.refundCents)} back.`,
				title: "Sponsored quest not approved",
			};
		case "timedOut":
			return {
				message: `Nobody reviewed your sponsored quest ${quest} within ${L.reviewTimeoutHours} hours, so it was closed. You got ${usd(event.refundCents)} back.`,
				title: "Sponsored quest closed",
			};
		case "takenDown":
			return {
				message: `Staff took down your sponsored quest ${quest}: ${sentence(event.reason)} You got ${usd(event.refundCents)} back.`,
				title: "Sponsored quest taken down",
			};
		case "paid":
			return {
				message: `You finished ${quest} and got ${usd(event.cents)}, paid by ${event.sponsor}.`,
				title: "Sponsored quest finished",
			};
		default:
			return {
				message: `Your sponsored quest ${quest} is over. ${paidPlayers(event.paid)}${event.refundCents > 0 ? ` You got ${usd(event.refundCents)} back.` : ""}`,
				title: "Sponsored quest over",
			};
	}
}

/** Tell `recipientId`, inside the caller's transaction. */
export async function notifySponsoredQuest(
	recipientId: Id,
	quest: { _id: Id; description: string },
	event: SponsoredQuestEvent,
	session: mongoose.ClientSession
): Promise<void> {
	await notify(
		{
			category: "system",
			href: event.kind === "paid" ? "/contracts/daily" : "/contracts/sponsor",
			...sponsoredQuestCopy(quest.description, event),
			payload: { sponsoredQuestId: String(quest._id) },
			recipientId,
			type: TYPES[event.kind],
		},
		session
	);
}
