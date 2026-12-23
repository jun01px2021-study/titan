// "I stand as a target" and "I need a target" (#1758): one offer per player.
import { HIRE_LIMITS, type HireOfferInput } from "@hype/contracts/hire";
import { findBlockedWord } from "@hype/contracts/text-blocklist";
import { HireOfferModel } from "@hype/db";

import { plainContractText } from "../player-contracts/text";
import { hireError } from "./errors";
import { assertMayHire } from "./gates";
import { type HireCtx, type Id, type OfferRow, playerOf } from "./types";

function cleanNote(input: string): string {
	const note = plainContractText(input);
	if (note.length > HIRE_LIMITS.noteMax) {
		throw hireError(
			"invalid",
			`The note must be at most ${HIRE_LIMITS.noteMax} characters.`
		);
	}
	if (findBlockedWord(note)) {
		throw hireError("invalid", "The note contains a word that is not allowed.");
	}
	return note;
}

/** Put up my offer, or change it. Jobs already asked for keep their terms. */
export async function saveOffer(
	userId: Id | string,
	input: HireOfferInput,
	ctx: HireCtx
): Promise<OfferRow> {
	const me = await playerOf(userId, ctx.session);
	await assertMayHire(me.userId, input.kind, ctx.now, {
		self: true,
		session: ctx.session,
	});
	const offer = await HireOfferModel.findOneAndUpdate(
		{ userId: me.userId },
		{
			$set: {
				active: true,
				kind: input.kind,
				maxMinutes: input.maxMinutes,
				minMinutes: input.minMinutes,
				note: cleanNote(input.note ?? ""),
				pricePerMinute: input.pricePerMinute,
				steamId: me.steamId,
			},
		},
		{ returnDocument: "after", session: ctx.session, upsert: true }
	).lean<OfferRow>();
	return offer as OfferRow;
}

/** Take my offer down. Nothing happens when there is none. */
export async function closeOffer(
	userId: Id | string,
	ctx: HireCtx
): Promise<void> {
	await HireOfferModel.updateOne(
		{ active: true, userId },
		{ $set: { active: false } },
		{ session: ctx.session }
	);
}
