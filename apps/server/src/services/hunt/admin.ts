// Staff side of The Hunt (#387): write a hunt, choose its prize, start it, end
// it without a winner. A hunt starts only with an Iconic item that nobody has
// or ever had (./prizes.ts). Hunts can also start by themselves (./start.ts).
// Every change is in the staff log.
import {
	HUNT_CARD_COUNT,
	HUNT_NUMBER_MAX,
	type HuntCreate,
	type HuntEdit,
	type HuntItem,
	type StaffHunt,
	type StaffHunts,
} from "@hype/contracts/hunt";
import { HuntCardModel, HuntModel, mongoose } from "@hype/db";
import { isDuplicateKeyError } from "@hype/db/lib/errors";
import { withTransaction } from "@hype/db/lib/tx";

import { conflict, notFound } from "../../lib/errors";
import { logStaffAction, type StaffActor } from "../admin/logs";
import {
	type HuntCardDoc,
	type HuntDoc,
	type Id,
	iso,
	itemsById,
	winnerCardsOf,
	winnerOf,
} from "./hunts";
import { checkPrize, freePrizes } from "./prizes";
import { huntRun, huntSettings } from "./settings";
import { prepareStart, startFields } from "./start";

type Session = mongoose.ClientSession;

function staffHunt(
	hunt: HuntDoc,
	cards: readonly HuntCardDoc[],
	prizes: ReadonlyMap<string, HuntItem>
): StaffHunt {
	const out = cards.find((card) => !card.foundBy && card.placement);
	return {
		endedAt: iso(hunt.endedAt),
		endsAt: iso(hunt.endsAt),
		found: cards.filter((card) => card.foundBy).length,
		gapMinutes: hunt.gapMinutes,
		hidden: out?.placement
			? {
					card: out.card,
					confirmedAt: iso(out.placement.confirmedAt),
					map: out.placement.map,
					serverId: String(out.placement.serverId),
				}
			: null,
		name: hunt.name,
		nextAt: iso(hunt.nextAt),
		number: hunt.number,
		prize: prizes.get(String(hunt.prizeItemId)) ?? null,
		startedAt: iso(hunt.startedAt),
		state: hunt.state,
		theme: hunt.theme,
		winner: winnerOf(hunt),
		winnerCards: winnerCardsOf(hunt),
	};
}

/** `GET /api/admin/hunts`. */
export async function staffHunts(): Promise<StaffHunts> {
	const hunts = await HuntModel.find()
		.sort({ number: -1 })
		.limit(100)
		.lean<HuntDoc[]>();
	const [cards, prizes, free, run] = await Promise.all([
		HuntCardModel.find({ huntId: { $in: hunts.map((hunt) => hunt._id) } }).lean<
			HuntCardDoc[]
		>(),
		itemsById(hunts.map((hunt) => hunt.prizeItemId)),
		freePrizes(),
		huntRun(),
	]);
	return {
		hunts: hunts.map((hunt) =>
			staffHunt(
				hunt,
				cards.filter((card) => String(card.huntId) === String(hunt._id)),
				prizes
			)
		),
		prizes: free,
		run,
	};
}

const toId = (id: string): Id => new mongoose.Types.ObjectId(id);

async function huntByNumber(
	number: number,
	session?: Session
): Promise<HuntDoc> {
	const hunt = await HuntModel.findOne({ number }, null, {
		session,
	}).lean<HuntDoc>();
	if (!hunt) {
		throw notFound("There is no such hunt.");
	}
	return hunt;
}

/** `POST /api/admin/hunts`: a draft; nobody but staff sees it. */
export async function createHunt(
	actor: StaffActor,
	input: HuntCreate
): Promise<StaffHunts> {
	try {
		await withTransaction(async (session) => {
			const last = await HuntModel.findOne({}, { number: 1 }, { session })
				.sort({ number: -1 })
				.lean<{ number: number }>();
			const number = (last?.number ?? 0) + 1;
			if (number > HUNT_NUMBER_MAX) {
				throw conflict("There are no numbers left for a new hunt.");
			}
			const prizeItemId = input.prizeItemId ? toId(input.prizeItemId) : null;
			if (prizeItemId) {
				await checkPrize(prizeItemId, number, session);
			}
			await HuntModel.create(
				[
					{
						gapMinutes: input.gapMinutes,
						name: input.name,
						number,
						prizeItemId,
						theme: input.theme,
					},
				],
				{ session }
			);
			await logStaffAction(actor, `wrote hunt ${number}, ${input.name}`, {
				session,
			});
		});
	} catch (error) {
		if (isDuplicateKeyError(error)) {
			throw conflict("Another hunt was written at the same moment. Try again.");
		}
		throw error;
	}
	return await staffHunts();
}

/** `PATCH /api/admin/hunts/:number`: only before it starts. */
export async function editHunt(
	actor: StaffActor,
	number: number,
	input: HuntEdit
): Promise<StaffHunts> {
	await withTransaction(async (session) => {
		await huntByNumber(number, session);
		const { prizeItemId, ...rest } = input;
		const set: Record<string, unknown> = Object.fromEntries(
			Object.entries(rest).filter(([, value]) => value !== undefined)
		);
		if (prizeItemId !== undefined) {
			set.prizeItemId = prizeItemId ? toId(prizeItemId) : null;
			if (prizeItemId) {
				await checkPrize(toId(prizeItemId), number, session);
			}
		}
		if (Object.keys(set).length === 0) {
			return;
		}
		const res = await HuntModel.updateOne(
			{ number, state: "draft" },
			{ $set: set },
			{ session }
		);
		if (res.matchedCount === 0) {
			throw conflict("This hunt has started. It can't be changed any more.");
		}
		await logStaffAction(
			actor,
			`changed hunt ${number}: ${Object.keys(set).join(", ")}`,
			{ session }
		);
	});
	return await staffHunts();
}

/**
 * `POST /api/admin/hunts/:number/start`. The items and the title are written
 * before the transaction (./start.ts).
 */
export async function startHunt(
	actor: StaffActor,
	number: number,
	now: Date = new Date()
): Promise<StaffHunts> {
	const draft = await huntByNumber(number);
	if (draft.state !== "draft") {
		throw conflict("This hunt has already started.");
	}
	if (!draft.prizeItemId) {
		throw conflict("Choose an Iconic prize first.");
	}
	await checkPrize(draft.prizeItemId, number);
	if (await HuntModel.exists({ state: "running" })) {
		throw conflict("Another hunt is running. Only one runs at a time.");
	}
	const settings = await huntSettings();
	const cards = await prepareStart(number, settings);
	try {
		await withTransaction(async (session) => {
			const hunt = await huntByNumber(number, session);
			if (!hunt.prizeItemId) {
				throw conflict("Choose an Iconic prize first.");
			}
			await checkPrize(hunt.prizeItemId, number, session);
			const res = await HuntModel.updateOne(
				{ _id: hunt._id, prizeItemId: hunt.prizeItemId, state: "draft" },
				{ $set: startFields(now, settings) },
				{ session }
			);
			if (res.modifiedCount === 0) {
				throw conflict("This hunt has already started.");
			}
			await HuntCardModel.insertMany(
				cards.map((card) => ({ ...card, huntId: hunt._id })),
				{ session }
			);
			await logStaffAction(
				actor,
				`started hunt ${number}, ${hunt.name}, with ${HUNT_CARD_COUNT} cards`,
				{ session }
			);
		});
	} catch (error) {
		if (isDuplicateKeyError(error)) {
			throw conflict("Another hunt is running. Only one runs at a time.");
		}
		throw error;
	}
	return await staffHunts();
}

/** `POST /api/admin/hunts/:number/cancel`: found cards stay with their owners. */
export async function cancelHunt(
	actor: StaffActor,
	number: number,
	now: Date = new Date()
): Promise<StaffHunts> {
	await withTransaction(async (session) => {
		const hunt = await huntByNumber(number, session);
		const res = await HuntModel.updateOne(
			{ _id: hunt._id, state: { $in: ["draft", "running"] } },
			{ $set: { endedAt: now, nextAt: null, state: "cancelled" } },
			{ session }
		);
		if (res.modifiedCount === 0) {
			throw conflict("This hunt is already over.");
		}
		await HuntCardModel.updateMany(
			{ huntId: hunt._id },
			{ $set: { placement: null } },
			{ session }
		);
		await logStaffAction(
			actor,
			`ended hunt ${number}, ${hunt.name}, without a winner`,
			{ session }
		);
	});
	return await staffHunts();
}
