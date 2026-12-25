// What waits for one player in the arcade and in Secret Santa (#1869): the
// farm, Fort Fortune's daily bonus, today's sleigh route, the lotteries they had tickets in and the
// gift they can open. Reads only the player's own rows, and never makes a
// farm or a fort for somebody who does not play them.
import { isAdult } from "@hype/contracts/age";
import { dripsAt, FARM_RULES, farmDay } from "@hype/contracts/farm-catalog";
import { sleighDay, sleighSeason } from "@hype/contracts/sleigh-season";
import { utcDay } from "@hype/contracts/utc-day";
import type { NewsTodo } from "@hype/contracts/whats-new";
import {
	FarmPlotModel,
	FortuneBoardModel,
	LotteryModel,
	LotteryTicketModel,
	type mongoose,
	SecretSantaParcelModel,
	SleighBestModel,
} from "@hype/db";

import { ageChecksOn } from "../../lib/age-checks";
import { BED_FIELDS, type Beds, cropsOf, isRipe } from "../farm/crops";
import { clockOf, type Plot } from "../farm/plot";
import { currentEvent } from "../secret-santa/schedule";
import { revealed } from "../secret-santa/views";
import { SEASON } from "../sleigh/board";
import { cached } from "../stats/cache";
import { list, type NewList, oldestNews } from "./lists";
import { newInArcade } from "./more-lists";
import { type NewsPlayer, userObjectId } from "./player-lists";

type Id = mongoose.Types.ObjectId;

const FARM = "/arcade/farm";
const FORTUNE = "/arcade/fortune";
const SLEIGH = "/arcade/sleigh";
/** The pages in the arcade's list that are for 18 and over. */
const CHANCE_PAGES = ["/arcade/daily", FORTUNE, "/arcade/lottery"];

const EVENT_TTL_MS = 60_000;

/** The games of chance are for 18 and over (lib/age-gate.ts): no mark leads there. */
const playsChance = ({ ageBracket }: NewsPlayer) =>
	!ageChecksOn() || isAdult(ageBracket);

type FarmRow = Beds & Pick<Plot, "checkInDay" | "drips" | "dripsAt">;

/** What the farm needs now, for who still plays it. A ripe crop always waits. */
async function farmTodo(player: NewsPlayer, now: Date): Promise<NewsTodo[]> {
	const plot = await FarmPlotModel.findOne(
		{ userId: userObjectId(player.id) },
		{ ...BED_FIELDS, checkInDay: 1, drips: 1, dripsAt: 1 }
	).lean<FarmRow | null>();
	if (!plot) {
		return [];
	}
	const { checkInDay } = plot;
	const crops = cropsOf(plot);
	const oldest = oldestNews(now);
	const plays =
		checkInDay >= farmDay(oldest) ||
		crops.some((crop) => crop.plantedAt > oldest);
	const todo: NewsTodo[] = [];
	if (crops.some((crop) => isRipe(plot, crop))) {
		todo.push({ id: FARM, kind: "farm-harvest" });
	} else if (
		plays &&
		crops.length > 0 &&
		dripsAt(clockOf(plot), now.getTime()).drips >= FARM_RULES.regenCap
	) {
		// A full tank fills no further: water is lost until some is poured.
		todo.push({ id: FARM, kind: "farm-water" });
	}
	if (plays && checkInDay !== farmDay(now)) {
		todo.push({ id: FARM, kind: "farm-check-in" });
	}
	return todo;
}

/** Fort Fortune's daily bonus, for who spun in the last weeks. */
async function fortuneTodo(player: NewsPlayer, now: Date): Promise<NewsTodo[]> {
	const waits = await FortuneBoardModel.exists({
		checkInDay: { $ne: utcDay(now) },
		lastSpinAt: { $gt: oldestNews(now) },
		userId: userObjectId(player.id),
	});
	return waits ? [{ id: FORTUNE, kind: "fortune-check-in" }] : [];
}

/** Today's sleigh route, for who flies this December and has not flown it. */
export async function sleighTodo(
	{ id }: Pick<NewsPlayer, "id">,
	now: Date
): Promise<NewsTodo[]> {
	const { open, year } = sleighSeason(now);
	if (!open) {
		return [];
	}
	const day = sleighDay(now);
	const flown = await SleighBestModel.find(
		{ day: { $in: [SEASON, day] }, userId: userObjectId(id), year },
		{ day: 1 }
	).lean<{ day: number }[]>();
	return flown.length > 0 && flown.every((best) => best.day !== day)
		? [{ id: SLEIGH, kind: "sleigh-route" }]
		: [];
}

/** New games and rounds, and what waits in the games the player plays. */
export async function arcadeNews(player: NewsPlayer): Promise<NewList> {
	const now = new Date();
	const chance = playsChance(player);
	const [games, farm, fortune, sleigh] = await Promise.all([
		newInArcade(),
		farmTodo(player, now),
		chance ? fortuneTodo(player, now) : [],
		sleighTodo(player, now),
	]);
	return {
		asOf: games.asOf,
		items: chance
			? games.items
			: games.items.filter(({ id }) => !CHANCE_PAGES.includes(id)),
		todo: [...farm, ...fortune, ...sleigh],
	};
}

const drawnLotteries = list("lottery", async (now) => {
	const rows = await LotteryModel.find(
		{ endedAt: { $gt: oldestNews(now), $lte: now }, status: "drawn" },
		{ endedAt: 1 }
	).lean<{ _id: Id; endedAt: Date }[]>();
	return rows.map((row) => ({ at: row.endedAt, id: String(row._id) }));
});

/** Drawn lotteries the player had tickets in. */
export async function lotteryResults(
	player: NewsPlayer,
	since: Date
): Promise<NewList> {
	const drawn = await drawnLotteries();
	const recent = drawn.items.filter(({ at }) => at > since);
	if (recent.length === 0 || !playsChance(player)) {
		return { asOf: drawn.asOf, items: [] };
	}
	const mine = await LotteryTicketModel.distinct("lotteryId", {
		lotteryId: { $in: recent.map(({ id }) => userObjectId(id)) },
		userId: userObjectId(player.id),
	});
	const played = new Set(mine.map(String));
	return {
		asOf: drawn.asOf,
		items: recent.filter(({ id }) => played.has(id)),
	};
}

const santaEvent = () =>
	cached("whats-new:santa-event", EVENT_TTL_MS, () => currentEvent(new Date()));

/** The wrapped gift under the tree, from opening day until it is opened. */
export async function santaGift(player: NewsPlayer): Promise<NewList> {
	const asOf = new Date();
	const event = await santaEvent();
	const parcel =
		event && revealed(event, asOf)
			? await SecretSantaParcelModel.exists({
					eventId: event._id,
					recipientId: userObjectId(player.id),
					state: "wrapped",
				})
			: null;
	return {
		asOf,
		items: [],
		todo: parcel ? [{ id: String(parcel._id), kind: "santa-gift" }] : [],
	};
}
