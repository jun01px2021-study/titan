// A hunt starts (#387): by hand, or by itself with the first prize of the
// queue, some days after the last one ended (#2027).
import {
	HUNT_CARD_COUNT,
	HUNT_GAP_DEFAULT,
	HUNT_NUMBER_MAX,
	HUNT_TITLE_COLOR,
	HUNT_TITLE_KEY,
	HUNT_TITLE_TEXT,
} from "@hype/contracts/hunt";
import { HUNT_QUEUE_LOW } from "@hype/contracts/hunt-run";
import {
	HUNT_SETTINGS_KEY,
	HuntCardModel,
	HuntModel,
	HuntSettingsModel,
	type mongoose,
	StoreItemModel,
} from "@hype/db";
import { isDuplicateKeyError } from "@hype/db/lib/errors";
import { withTransaction } from "@hype/db/lib/tx";

import { HttpError } from "../../lib/errors";
import { logStaffAction } from "../admin/logs";
import { notifyAdmins } from "../game/core/budgets";
import { DAY_MS } from "../game/players-chat/util";
import { invalidateStoreCatalog } from "../inventory/catalog-cache";
import { ensureTitleDefinition } from "../titles/grants";
import { ensureHuntCards } from "./cards";
import { HUNT_ACTOR, type Id, lastEnded, runningHunt } from "./hunts";
import { checkPrize } from "./prizes";
import {
	type HuntSettingsDoc,
	huntSettings,
	nextStartAt,
	returnDaysOf,
} from "./settings";

type Session = mongoose.ClientSession;

const STAFF_PATH = "/admin/hunts";

/**
 * The items and the title a hunt needs. They are written before its start:
 * they are not part of the transaction and do no harm on their own.
 */
export async function prepareStart(
	number: number,
	settings: HuntSettingsDoc
): Promise<{ card: number; itemId: Id }[]> {
	const cards = await ensureHuntCards(number, returnDaysOf(settings));
	await ensureTitleDefinition({
		color: HUNT_TITLE_COLOR,
		key: HUNT_TITLE_KEY,
		text: HUNT_TITLE_TEXT,
	});
	invalidateStoreCatalog();
	return cards;
}

/** What a hunt is written to when it starts. */
export const startFields = (now: Date, settings: HuntSettingsDoc) => ({
	endsAt: new Date(now.getTime() + settings.lengthDays * DAY_MS),
	nextAt: now,
	startedAt: now,
	state: "running" as const,
	tickAt: now,
});

/** The first prize of the queue that is still fit; unfit ones leave it. */
async function firstPrize(queue: readonly Id[]): Promise<Id | null> {
	for (const itemId of queue) {
		try {
			// biome-ignore lint/performance/noAwaitInLoops: the first fit one ends the loop
			await checkPrize(itemId, 0);
			return itemId;
		} catch (error) {
			if (!(error instanceof HttpError)) {
				throw error;
			}
			await dropPrize(itemId, error.message);
		}
	}
	return null;
}

async function dropPrize(itemId: Id, why: string): Promise<void> {
	await withTransaction(async (session) => {
		const res = await HuntSettingsModel.updateOne(
			{ key: HUNT_SETTINGS_KEY, queue: itemId },
			{ $pull: { queue: itemId } },
			{ session }
		);
		if (res.modifiedCount === 0) {
			return;
		}
		const item = await StoreItemModel.findById(
			itemId,
			{ name: 1 },
			{ session }
		).lean<{ name: string }>();
		await logStaffAction(
			HUNT_ACTOR,
			`took ${item?.name ?? "an item"} out of the queue of prizes: ${why}`,
			{ session }
		);
	});
}

/** Staff hear once per hunt that the next one can't start. */
async function tellEmpty(last: number): Promise<void> {
	const res = await HuntSettingsModel.updateOne(
		{ emptyAfter: { $ne: last }, key: HUNT_SETTINGS_KEY },
		{ $set: { emptyAfter: last } }
	);
	if (res.modifiedCount > 0) {
		await notifyAdmins({
			message:
				"The next hunt can't start: there is no prize in the queue. Add an Iconic item nobody has or had.",
			payload: { href: STAFF_PATH },
			title: "The Hunt needs a prize",
			type: "hunt.prizes.empty",
		});
	}
}

async function tellLow(left: number): Promise<void> {
	await notifyAdmins({
		message: `${left === 1 ? "1 prize is" : `${left} prizes are`} left in the queue of The Hunt. Without a prize no hunt starts.`,
		payload: { href: STAFF_PATH },
		title: "The Hunt runs out of prizes",
		type: "hunt.prizes.low",
	});
}

interface Start {
	cards: { card: number; itemId: Id }[];
	now: Date;
	number: number;
	prizeItemId: Id;
	settings: HuntSettingsDoc;
}

/** Writes the hunt that runs; how many prizes are left. Null: not now. */
async function writeHunt(
	{ cards, now, number, prizeItemId, settings }: Start,
	session: Session
): Promise<number | null> {
	const left = await HuntSettingsModel.findOneAndUpdate(
		{ auto: true, key: HUNT_SETTINGS_KEY, queue: prizeItemId },
		{ $pull: { queue: prizeItemId } },
		{ returnDocument: "after", session }
	).lean<{ queue: Id[] }>();
	if (!left) {
		// Staff turned it off or changed the queue in this very moment.
		return null;
	}
	await checkPrize(prizeItemId, number, session);
	const name = `Hunt ${number}`;
	const [hunt] = await HuntModel.create(
		[
			{
				...startFields(now, settings),
				gapMinutes: HUNT_GAP_DEFAULT,
				name,
				number,
				prizeItemId,
			},
		],
		{ session }
	);
	if (!hunt) {
		throw new Error(`hunt ${number} was not written`);
	}
	await HuntCardModel.insertMany(
		cards.map((card) => ({ ...card, huntId: hunt._id })),
		{ session }
	);
	await logStaffAction(
		HUNT_ACTOR,
		`started hunt ${number}, ${name}, with ${HUNT_CARD_COUNT} cards`,
		{ session }
	);
	return left.queue.length;
}

/** Starts the next hunt when it is time; its number, else null. */
export async function startNextHunt(
	now: Date = new Date()
): Promise<number | null> {
	const settings = await huntSettings();
	if (!settings.auto || (await runningHunt())) {
		return null;
	}
	if (nextStartAt(settings, await lastEnded(), now) > now) {
		return null;
	}
	const last = await HuntModel.findOne({}, { number: 1 })
		.sort({ number: -1 })
		.lean<{ number: number }>();
	const prizeItemId = await firstPrize(settings.queue);
	if (!prizeItemId) {
		await tellEmpty(last?.number ?? 0);
		return null;
	}
	const number = (last?.number ?? 0) + 1;
	if (number > HUNT_NUMBER_MAX) {
		throw new Error("there are no numbers left for a new hunt");
	}
	const cards = await prepareStart(number, settings);
	let left: number | null;
	try {
		left = await withTransaction((session) =>
			writeHunt({ cards, now, number, prizeItemId, settings }, session)
		);
	} catch (error) {
		// Another run, or staff by hand, started one at the same moment.
		if (isDuplicateKeyError(error)) {
			return null;
		}
		throw error;
	}
	if (left === null) {
		return null;
	}
	if (left <= HUNT_QUEUE_LOW) {
		await tellLow(left);
	}
	return number;
}
