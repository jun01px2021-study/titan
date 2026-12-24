// Shared by the fishing tests: a hand that lands every fight, and anglers with
// a line or a basket put in place.
import {
	type FishingCatchId,
	fishingCatch,
} from "@hype/contracts/fishing-catches";
import {
	mayToggle,
	type ReelSetup,
	reelRuns,
	reelStart,
	reelStep,
} from "@hype/contracts/fishing-reel";
import { catchCents } from "@hype/contracts/fishing-rules";
import {
	FishingBestModel,
	FishingModel,
	FishingSaleModel,
	mongoose,
} from "@hype/db";

import type { Oid } from "../commerce/test-helpers";

/** What a steady hand presses, and how many ticks the fight takes it. */
export function steadyHand(fight: ReelSetup): {
	ticks: number;
	toggles: number[];
} {
	const runs = reelRuns(fight);
	const toggles: number[] = [];
	let state = reelStart();
	while (!state.end) {
		let want = state.held;
		if (state.tension > (state.running ? 55 : 80)) {
			want = false;
		} else if (state.tension < 40) {
			want = true;
		}
		const change = want !== state.held && mayToggle(toggles, state.tick + 1);
		if (change) {
			toggles.push(state.tick + 1);
		}
		state = reelStep(fight, runs, state, change ? want : state.held);
	}
	if (state.end !== "landed") {
		throw new Error(`the steady hand lost the fight: ${state.end}`);
	}
	return { ticks: state.tick, toggles };
}

/** A line whose float goes under at `biteAt`. */
export const lineOf = (
	biteAt: Date,
	fields: { catchId?: FishingCatchId; grams?: number; struckAt?: Date } = {}
) => ({
	_id: new mongoose.Types.ObjectId(),
	biteAt,
	calm: false,
	catchId: "boot" as FishingCatchId,
	grams: 900,
	pull: 1,
	seed: 20_261_202,
	struckAt: null as Date | null,
	...fields,
});

export const basketItem = (catchId: FishingCatchId, grams?: number) => {
	const thing = fishingCatch(catchId);
	const weight = grams ?? thing.grams[1];
	return {
		_id: new mongoose.Types.ObjectId(),
		catchId,
		cents: catchCents(thing, weight),
		grams: weight,
	};
};

export const angler = (userId: Oid, fields: Record<string, unknown> = {}) =>
	FishingModel.create({ userId, v: 1, ...fields });

export const rowOf = (userId: Oid) => FishingModel.findOne({ userId }).lean();

export const emptyPond = () =>
	Promise.all([
		FishingModel.deleteMany({}),
		FishingSaleModel.deleteMany({}),
		FishingBestModel.deleteMany({}),
	]);
