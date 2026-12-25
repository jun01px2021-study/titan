// Staff set a season's own name, its boss and the amounts of its community goal
// (#534), for the running season and the next ones. The dates are not here:
// they follow the month clock (./clock.ts), and ./end.ts moves the running end.
//
// A season that has ended never changes, so its standings, rewards and mails
// keep the name they had. A goal that is made stays as it is, because players
// may have been paid for its milestones already.
import type { SeasonGoalAmounts } from "@hype/contracts/season-goal";
import {
	SEASON_PLANS_AHEAD,
	type SeasonBoss,
	type SeasonPlan,
	type SeasonPlanInput,
	type SeasonPlans,
} from "@hype/contracts/season-plans";
import {
	CampaignModel,
	SeasonGoalModel,
	SeasonModel,
	SeasonPlanModel,
} from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";

import { conflict, notFound } from "../../../lib/errors";
import { logStaffAction, type StaffActor } from "../../admin/logs";
import { clearCache } from "../../stats/cache";
import { nextSeasonWindow, type SeasonWindow, seasonName } from "./clock";
import { type SeasonPlanLean, seasonPlan } from "./plan-store";
import { type ClientSession, seasonAtTime } from "./seasons";

/** The running season and the ones after it; empty before Season 1. */
async function openWindows(
	now: Date,
	session?: ClientSession
): Promise<SeasonWindow[]> {
	const running = await seasonAtTime(now, session);
	if (!running) {
		return [];
	}
	const windows = [running];
	let last = running;
	for (let i = 0; i < SEASON_PLANS_AHEAD; i += 1) {
		last = nextSeasonWindow(last);
		windows.push(last);
	}
	return windows;
}

/** The running season has its name already; a later one has the planned name. */
const nameInForce = (
	window: SeasonWindow,
	running: boolean,
	plan: SeasonPlanLean | null | undefined
): string => (running ? window.name : (plan?.name ?? window.name));

export async function seasonPlans(now = new Date()): Promise<SeasonPlans> {
	const windows = await openWindows(now);
	const numbers = windows.map((w) => w.number);
	const [plans, made] = await Promise.all([
		SeasonPlanModel.find({ number: { $in: numbers } }).lean<SeasonPlanLean[]>(),
		SeasonGoalModel.find(
			{ season: { $in: numbers } },
			{ _id: 0, goals: 1, season: 1 }
		).lean<{ goals: SeasonGoalAmounts; season: number }[]>(),
	]);
	const items = windows.map((window, i): SeasonPlan => {
		const { number } = window;
		const plan = plans.find((p) => p.number === number);
		const name = nameInForce(window, i === 0, plan);
		return {
			boss: plan?.boss ?? "any",
			endsAt: window.endsAt.toISOString(),
			goalMade: made.find((g) => g.season === number)?.goals ?? null,
			goals: plan?.goals ?? null,
			name,
			number,
			ownName: name === seasonName(number) ? null : name,
			running: i === 0,
			startsAt: window.startsAt.toISOString(),
		};
	});
	return { items };
}

interface Settings {
	boss: SeasonBoss;
	goals: SeasonGoalAmounts | null;
	name: string;
}

const goalWords = (goals: SeasonGoalAmounts | null): string =>
	goals
		? `${goals.kills} kills, ${goals.rounds} rounds and ${goals.healing} healing`
		: "automatic";

/** What a save changes, in words for the staff log. */
function changesOf(before: Settings, after: Settings): string[] {
	const goals = [goalWords(before.goals), goalWords(after.goals)];
	return [
		before.name === after.name
			? null
			: `name from "${before.name}" to "${after.name}"`,
		before.boss === after.boss
			? null
			: `boss from ${before.boss} to ${after.boss}`,
		goals[0] === goals[1]
			? null
			: `community goal from ${goals[0]} to ${goals[1]}`,
	].filter((change) => change !== null);
}

/**
 * The new name on the season that runs, and on its battle pass, unless staff
 * gave the pass a name of its own.
 */
async function renameRunning(
	number: number,
	from: string,
	to: string,
	now: Date,
	session: ClientSession
): Promise<void> {
	await SeasonModel.updateOne(
		{ endsAt: { $gt: now }, number, status: "active" },
		{ $set: { name: to } },
		{ session }
	);
	await CampaignModel.updateOne(
		{ name: from, seasonNumber: number },
		{ $set: { name: to } },
		{ session }
	);
}

/** Save every setting of one season. The same settings again change nothing. */
export async function saveSeasonPlan(
	number: number,
	{ boss, goals, name, reason }: SeasonPlanInput,
	actor: StaffActor,
	now = new Date()
): Promise<SeasonPlans> {
	await withTransaction(async (session) => {
		const windows = await openWindows(now, session);
		const window = windows.find((w) => w.number === number);
		if (!window) {
			throw windows[0] && number < windows[0].number
				? conflict(
						`Season ${number} has ended: its settings can no longer change`
					)
				: notFound("Season not found");
		}
		const running = window === windows[0];
		const plan = await seasonPlan(number, session);
		const before: Settings = {
			boss: plan?.boss ?? "any",
			goals: plan?.goals ?? null,
			name: nameInForce(window, running, plan),
		};
		const after: Settings = { boss, goals, name: name ?? seasonName(number) };
		const changes = changesOf(before, after);
		if (changes.length === 0) {
			return;
		}
		if (
			goalWords(before.goals) !== goalWords(after.goals) &&
			(await SeasonGoalModel.exists({ season: number }).session(session))
		) {
			throw conflict(
				`The community goal of Season ${number} is made: it can no longer change`
			);
		}
		await SeasonPlanModel.updateOne(
			{ number },
			{ $set: { boss, goals, name } },
			{ session, upsert: true }
		);
		if (running && before.name !== after.name) {
			await renameRunning(number, before.name, after.name, now, session);
		}
		await logStaffAction(
			actor,
			`changed Season ${number}: ${changes.join(", ")} (${reason})`,
			{ session }
		);
	});
	clearCache("seasons:");
	return await seasonPlans(now);
}
