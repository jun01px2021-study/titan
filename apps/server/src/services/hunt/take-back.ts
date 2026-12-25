// A card goes from its holder back into play (#2027): the holder stopped
// playing, or is banned. One transaction per card reads everything again
// (who holds it, the last play, the ban, the switch), closes what holds the
// copy, ends it, and writes the item history, the staff log and the notice.
// Only cards of the hunt that runs: later they are souvenirs.
import {
	type HuntCardPlace,
	huntCardName,
	type StaffHuntCards,
} from "@hype/contracts/hunt";
import {
	HuntCardModel,
	HuntModel,
	type mongoose,
	ProfileModel,
} from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";

import { logStaffAction } from "../admin/logs";
import { bannedAmong } from "../core/bans";
import { clearItemCaches } from "../market/settlement";
import { type CardCopy, endCardCopy, findCopy } from "./copy";
import {
	backInPlay,
	cardsOf,
	HUNT_ACTOR,
	type HuntCardDoc,
	type HuntDoc,
	type Id,
	iso,
	runningHunt,
} from "./hunts";
import { type HuntSettingsDoc, huntSettings } from "./settings";
import { backNote, tellHolder } from "./tell";
import {
	type DueCard,
	KEEP_SECONDS,
	type Look,
	leavesAt,
	lookAt,
	playedSince,
	playIsCounted,
} from "./watch";

type Session = mongoose.ClientSession;

/** Rolls the transaction back: the card stays, the next minute looks again. */
class NotNow extends Error {}

const day = (at: Date): string => at.toISOString().slice(0, 10);

/** Is it still true that the holder stopped playing? */
async function isIdle(
	hunt: HuntDoc,
	card: HuntCardDoc,
	copy: CardCopy,
	settings: HuntSettingsDoc,
	now: Date,
	session: Session
): Promise<boolean> {
	const { watch } = card;
	if (
		!(watch?.warnedAt && watch.holder.equals(copy.userId)) ||
		leavesAt(hunt, watch, settings, now) > now
	) {
		return false;
	}
	const played = await playedSince(watch.steamId, watch, now, session);
	return (
		played !== null &&
		played.seconds < KEEP_SECONDS &&
		(await playIsCounted(now, session))
	);
}

const isBanned = async (
	copy: CardCopy,
	now: Date,
	session: Session
): Promise<boolean> => {
	const [banned = false] = await bannedAmong(
		[{ steamId: copy.steamId, userId: copy.userId }],
		now,
		session
	);
	return banned;
};

const PLACE_TEXT: Record<HuntCardPlace, string> = {
	auction: "its auction was called off",
	bundle: "the bundle it was in was cancelled",
	collection: "it was in the collection book",
	elsewhere: "",
	inventory: "",
	listing: "its listing was taken down",
	wrapped: "it was wrapped as a present",
};

function logText(
	hunt: HuntDoc,
	card: HuntCardDoc,
	copy: CardCopy,
	why: DueCard["why"]
): string {
	const reason =
		why === "banned" || !card.watch
			? "banned"
			: `no play since ${day(card.watch.idleSince)}`;
	return `put the ${huntCardName(card.card)} of hunt ${hunt.number} back into play from ${copy.steamId ?? copy.userId} (${[reason, PLACE_TEXT[copy.place]].filter(Boolean).join("; ")})`;
}

/** Takes one card back. False when it stays, for whatever reason. */
export async function takeBack(
	huntId: Id,
	{ card: { _id, itemId, serial }, why }: DueCard,
	now: Date = new Date()
): Promise<boolean> {
	try {
		await withTransaction(async (session) => {
			const settings = await huntSettings(session);
			const card = await HuntCardModel.findOne({ _id, serial }, null, {
				session,
			}).lean<HuntCardDoc>();
			const copy = card && (await findCopy(card, session));
			if (!(copy && settings.returns)) {
				throw new NotNow();
			}
			// A win or an end at the same moment writes this row too: one of the two
			// starts over and sees what the other did.
			const hunt = await HuntModel.findOneAndUpdate(
				{ _id: huntId, state: "running" },
				{ $inc: { returns: 1 } },
				{ returnDocument: "after", session }
			).lean<HuntDoc>();
			if (!hunt) {
				throw new NotNow();
			}
			const still =
				why === "banned"
					? await isBanned(copy, now, session)
					: await isIdle(hunt, card, copy, settings, now, session);
			if (!(still && (await endCardCopy(card, copy, now, session)))) {
				throw new NotNow();
			}
			await HuntCardModel.updateOne(
				{ _id, serial },
				{ $set: backInPlay(now) },
				{ session }
			);
			await logStaffAction(HUNT_ACTOR, logText(hunt, card, copy, why), {
				session,
			});
			await tellHolder(copy.userId, backNote(card.card, why), session);
		});
	} catch (error) {
		if (error instanceof NotNow) {
			return false;
		}
		throw error;
	}
	clearItemCaches(itemId);
	return true;
}

/* --------------------------------- dry run -------------------------------- */

function verdict(
	look: Look | null,
	hunt: HuntDoc,
	settings: HuntSettingsDoc,
	counted: boolean,
	now: Date
): { due: boolean; leavesAt: Date | null; why: string } {
	const stays = { due: false, leavesAt: null };
	if (!look) {
		return { ...stays, why: "Used up, or on its way: it stays for now." };
	}
	if (look.copy.place === "elsewhere") {
		return { ...stays, why: "A game or a parcel holds it: it stays for now." };
	}
	if (look.banned) {
		return { due: true, leavesAt: now, why: "The holder is banned." };
	}
	if (!(look.watch && counted)) {
		return { ...stays, why: "Their play time can't be read: it stays." };
	}
	const at = leavesAt(hunt, look.watch, settings, now);
	const { warnedAt } = look.watch;
	const due = Boolean(warnedAt) && at <= now;
	if (due) {
		return { due, leavesAt: at, why: "They got the notice and did not play." };
	}
	return {
		due,
		leavesAt: at,
		why: warnedAt
			? "They got the notice."
			: "They get a notice before it goes back.",
	};
}

/**
 * `GET /api/admin/hunts/cards`: what would go back, and when. It only reads,
 * also while the switch is off.
 */
export async function previewReturns(
	now: Date = new Date()
): Promise<StaffHuntCards> {
	const hunt = await runningHunt();
	if (!hunt) {
		return { cards: [] };
	}
	const [settings, counted, all] = await Promise.all([
		huntSettings(),
		playIsCounted(now),
		cardsOf(hunt._id),
	]);
	const cards = all.filter((card) => typeof card.serial === "number");
	const looks = await Promise.all(cards.map((card) => lookAt(hunt, card, now)));
	const profiles = await ProfileModel.find(
		{ userId: { $in: looks.flatMap((look) => look?.copy.userId ?? []) } },
		{ name: 1, steamId: 1, userId: 1 }
	).lean<{ name?: string; steamId?: string; userId: Id }[]>();
	return {
		cards: cards.map((card, index) => {
			const look = looks[index] ?? null;
			const holder = profiles.find((row) =>
				look ? row.userId.equals(look.copy.userId) : false
			);
			const said = verdict(look, hunt, settings, counted, now);
			return {
				card: card.card,
				due: said.due,
				holder: holder
					? { name: holder.name ?? "", steamId: holder.steamId ?? "" }
					: null,
				idleSince: iso(look?.watch?.idleSince),
				leavesAt: iso(said.leavesAt),
				place: look?.copy.place ?? null,
				warnedAt: iso(look?.watch?.warnedAt),
				why: said.why,
			};
		}),
	};
}
