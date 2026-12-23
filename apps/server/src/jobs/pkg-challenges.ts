// Work package: challenges. Extra scheduled jobs owned by this package (append here).

import { ensureAotPacks } from "../services/challenges/aot-packs";
import { ARCADE_PACK } from "../services/challenges/arcade-pack";
import { startLiveSets } from "../services/challenges/auto-start";
import {
	completeCommunityChallenge,
	refreshCommunityChallenge,
} from "../services/challenges/community";
import { settleCommunityWeeks } from "../services/challenges/community-payout";
import { ensureCommunityPool } from "../services/challenges/community-pool";
import { ensureModeModules } from "../services/challenges/mode-modules";
import { carryOverMvmChallenges } from "../services/challenges/mvm-carry-over";
import { ensureMvmPacks } from "../services/challenges/mvm-packs";
import { priceBattlePassOnce } from "../services/challenges/price-battle-pass";
import { SANTA_HAT_PACK } from "../services/challenges/santa-hat-pack";
import { ensureSeasonContracts } from "../services/challenges/season-contracts";
import {
	ensureSeasonPack,
	SEASON_PACKS,
} from "../services/challenges/season-pack";
import { ensureTitlePacks } from "../services/challenges/title-packs";
import { syncTurnInGoals } from "../services/challenges/turn-in-goals";
import { unlockPastPacksOnce } from "../services/challenges/unlock-past";
import { resetSidePanelsOnce } from "../services/game/challenges-contracts/side-panel-backfill";
import { defineJob, type Job } from "./types";

/**
 * communitychallenge_refresh.php: starts the next weekly community challenge
 * when none is running (weeks end next Wednesday 00:00 UTC). The delayed
 * job queue runs it at the running week's `expiresAt` (jobs/stream/arm-rules.ts),
 * so the next week starts right away; this hourly schedule is the backstop.
 * A no-op while a week is running.
 */
export const communityChallengeRefresh = defineJob({
	name: "community-challenge-refresh",
	async run(ctx) {
		const result = await refreshCommunityChallenge();
		ctx.log("refresh", result);
		return result;
	},
	schedule: "6 * * * *",
});

/**
 * communitychallenge_complete.php: rewards every participant with a
 * Legendary chest once the current week reaches its goal (once per week).
 * Contributions complete the week inline; this is the backstop sweep.
 */
const communityChallengeComplete = defineJob({
	name: "community-challenge-complete",
	async run(ctx) {
		const result = await completeCommunityChallenge();
		if (result.completed) {
			ctx.log("completed", result);
		}
		return result;
	},
	schedule: "*/10 * * * *",
});

/**
 * Rewards by place (#1406): once a finished week's late points are in, its
 * places are fixed and everyone is paid what their place still earns. A no-op
 * when no finished week is waiting; a run that fails is taken up by the next.
 */
const communityChallengePayout = defineJob({
	name: "community-challenge-payout",
	async run(ctx) {
		const result = await settleCommunityWeeks({ signal: ctx.signal });
		for (const week of result) {
			ctx.log("payout", { ...week });
		}
		return result;
	},
	schedule: "*/10 * * * *",
});

/**
 * Puts the code-defined weekly goals (healing, critical damage: #360) in the
 * pool the refresh job picks from, each one once. A no-op once they exist.
 */
const communityChallengePool = defineJob({
	name: "community-challenge-pool",
	async run(ctx) {
		const result = await ensureCommunityPool();
		if (result.created.length > 0) {
			ctx.log("community pool", result);
		}
		return result;
	},
	runOnStart: true,
	schedule: "*/10 * * * *",
});

/** The code-defined packs `challenges-ensure-season-pack` puts in place. */
export const CODE_PACKS = [...SEASON_PACKS, ARCADE_PACK, SANTA_HAT_PACK];

/**
 * Puts the code-defined challenge packs in place (Smissmas: all five pay a
 * year of Titan Plus; Slender Fortress, #361; the Arcade Campaign, #989;
 * Santa Hat 2026, #1628) once each one is on. A no-op for a pack that exists.
 */
const ensureSeasonPackJob = defineJob({
	name: "challenges-ensure-season-pack",
	async run(ctx) {
		const results: Awaited<ReturnType<typeof ensureSeasonPack>>[] = [];
		for (const pack of CODE_PACKS) {
			// biome-ignore lint/performance/noAwaitInLoops: packs are put in place one at a time
			const result = await ensureSeasonPack(pack);
			if (
				result.created ||
				result.reason === "switched-on" ||
				result.reason === "missing-modules" ||
				result.reason === "missing-items"
			) {
				ctx.log("season pack", result);
			}
			results.push(result);
		}
		return results;
	},
	schedule: "*/10 * * * *",
});

/**
 * Machine Attacks and 30 Waves as normal challenge packs (#1482): makes the
 * sets and steps of the mission catalogue, hides a set while its mission is
 * out of play, and carries what players finished in the old checklist over to
 * their challenges (never paid again). A no-op once all is in place.
 */
const ensureMvmPacksJob = defineJob({
	name: "challenges-ensure-mvm-packs",
	async run(ctx) {
		const packs = await ensureMvmPacks();
		const changed =
			packs.created.length +
			packs.parked.length +
			packs.unparked.length +
			packs.addedSteps +
			packs.missing.length;
		if (changed > 0) {
			ctx.log("mvm packs", { ...packs });
		}
		const carried = await carryOverMvmChallenges();
		if (carried.rows > 0) {
			ctx.log("old mvm challenges carried over", { ...carried });
		}
		return { carried, packs };
	},
	runOnStart: true,
	schedule: "*/10 * * * *",
});

/**
 * The campaigns that pay titles (#1715): Defeat the Legends, a contract for
 * each Legend of the loaded roster from its first awake day on, and Special
 * Robots. A no-op once all is in place.
 */
const ensureTitlePacksJob = defineJob({
	name: "challenges-ensure-title-packs",
	async run(ctx) {
		const result = await ensureTitlePacks();
		if (result.added + result.parked > 0) {
			ctx.log("title packs", { ...result });
		}
		return result;
	},
	runOnStart: true,
	schedule: "*/10 * * * *",
});

/**
 * The Attack on Teufort campaign (#1626): a picture for every pack, the steps
 * Medic, Sniper and Spy never had, and the five classes that were off. Each
 * part is done once, so what staff change after that stays.
 */
const ensureAotPacksJob = defineJob({
	name: "challenges-ensure-aot-packs",
	async run(ctx) {
		const result = await ensureAotPacks();
		const changed =
			result.added.length +
			result.corrected +
			result.enabled.length +
			result.missing.length +
			result.pictures.length;
		if (changed > 0) {
			ctx.log("aot packs", { ...result });
		}
		return result;
	},
	runOnStart: true,
	schedule: "*/10 * * * *",
});

/**
 * Tags the daily contracts as the season's festive contracts (Christmas:
 * five turned in earn Santa Hat 2026) while no contract carries the season.
 * A no-op after that, so staff edits in the contract editor stay. Alerts
 * when there is no daily contract to tag: then nobody can earn the reward.
 */
const ensureSeasonContractsJob = defineJob({
	name: "contracts-ensure-season-tag",
	async run(ctx) {
		const result = await ensureSeasonContracts();
		if (result.tagged > 0) {
			ctx.log("season contracts tagged", { ...result });
		}
		if (result.reason === "none") {
			await ctx.alert(
				"no-season-contracts",
				`No enabled daily contract to tag for ${result.season}: nobody can earn its reward.`,
				{ ...result }
			);
		}
		return result;
	},
	runOnStart: true,
	schedule: "*/10 * * * *",
});

/**
 * Campaign goals that count contracts turned in (#1628): players whose
 * turn-ins are not on their goal yet, like the ones from before the campaign
 * was made. Every turn-in counts at once by itself. A no-op when all are up
 * to date.
 */
const syncTurnInGoalsJob = defineJob({
	name: "challenges-sync-turn-in-goals",
	async run(ctx) {
		const result = await syncTurnInGoals(new Date(), ctx.signal);
		if (result.players + result.failed > 0) {
			ctx.log("turn-in goals", { ...result });
		}
		return result;
	},
	runOnStart: true,
	schedule: "3-59/10 * * * *",
});

/** Rows in law_modules for the objectives of one game mode. A no-op once they exist. */
const ensureModeModulesJob = defineJob({
	name: "law-ensure-mode-modules",
	async run(ctx) {
		const result = await ensureModeModules();
		if (result.created.length > 0) {
			ctx.log("modules", result);
		}
		return result;
	},
	schedule: "*/10 * * * *",
});

/**
 * Live challenge sets start on their own (#644): every minute, each player on
 * a game server gets the challenges of every enabled, unlocked, unexpired set
 * that has no event code (and whose required sets they finished). Event sets
 * wait for their code. Idempotent: a run with nothing new writes nothing.
 */
const autoStartJob = defineJob({
	name: "challenges-auto-start",
	async run(ctx) {
		const result = await startLiveSets(new Date(), ctx.signal);
		if (result.rows > 0 || result.reenabled > 0) {
			ctx.log("started", { ...result });
		}
		return result;
	},
	schedule: "* * * * *",
});

/**
 * Every past challenge pack can be played again (#751): a one-time step at
 * the first deploy (services/challenges/unlock-past.ts), a single marker read
 * after that. Battle pass packs and disabled packs stay as they are.
 */
const unlockPastPacksJob = defineJob({
	name: "challenges-unlock-past-packs",
	async run(ctx) {
		const result = await unlockPastPacksOnce(new Date());
		if (result) {
			ctx.log("past packs unlocked", { ...result });
		}
		return result;
	},
	runOnStart: true,
	schedule: "17 * * * *",
});

/**
 * The Tour of Destruction packs are unlocked with gems (#190, #751): a
 * one-time step at the first deploy (services/challenges/price-battle-pass.ts),
 * a single marker read after that. Who has a pack keeps it.
 */
const priceBattlePassJob = defineJob({
	name: "challenges-price-battle-pass",
	async run(ctx) {
		const priced = await priceBattlePassOnce(new Date());
		if (priced) {
			ctx.log("battle pass packs priced", { priced });
		}
		return priced;
	},
	runOnStart: true,
	schedule: "27 * * * *",
});

/**
 * The side panel is on Auto for everyone who did not pick Manual by hand
 * (#1419). A one-time step at the first deploy
 * (services/game/challenges-contracts/side-panel-backfill.ts), a single marker
 * read after that.
 */
const autoSidePanelsJob = defineJob({
	name: "side-panel-auto-default",
	async run(ctx) {
		const result = await resetSidePanelsOnce(new Date());
		if (result) {
			ctx.log("side panels back on auto", { ...result });
		}
		return result;
	},
	runOnStart: true,
	schedule: "47 * * * *",
});

export const challengesJobs: Job[] = [
	communityChallengeRefresh,
	communityChallengeComplete,
	communityChallengePayout,
	communityChallengePool,
	ensureSeasonPackJob,
	ensureMvmPacksJob,
	ensureTitlePacksJob,
	ensureAotPacksJob,
	ensureSeasonContractsJob,
	ensureModeModulesJob,
	syncTurnInGoalsJob,
	unlockPastPacksJob,
	priceBattlePassJob,
	autoSidePanelsJob,
	autoStartJob,
];
